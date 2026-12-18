/**
 * PEXX API client (server only). Token calls are RSA-signed; business calls are
 * HMAC-SHA512-signed with the per-token secretKey. Tokens are cached in memory per
 * server instance and refreshed before they expire.
 *
 * Retries: a fresh nonce on a signature failure (1012) once; a new token on 1009/1010
 * or HTTP 401 once; maintenance (601) is reported, not retried here.
 * Every request has a 15 s timeout. `fetchImpl` and `now` are injectable for tests.
 */
import type { PexxConfig } from "./config.server";
import {
  pexxBodyHash,
  pexxBusinessStringToSign,
  pexxHmacSign,
  pexxMinifyJson,
  pexxNonce,
  pexxRsaSign,
  pexxTimestamp,
  pexxTokenStringToSign,
} from "./signing";

export type ConfiguredPexx = Extract<PexxConfig, { configured: true }>;

export class PexxApiError extends Error {
  constructor(
    message: string,
    /** PEXX business code (e.g. 4000 insufficient balance), or null for transport errors. */
    readonly code: number | null,
    readonly httpStatus: number | null,
    readonly traceId: string | null = null,
  ) {
    super(message);
    this.name = "PexxApiError";
  }
}

/** PEXX codes we explain to the operator in plain words (docs: Error Codes). */
export const PEXX_ERROR_TEXT: Record<number, string> = {
  1001: "PEXX rejected a field (invalid parameter).",
  1002: "PEXX could not find what was referenced.",
  1003: "PEXX says this already exists.",
  1004: "PEXX denied access for this merchant.",
  1005: "PEXX says the payout is already final.",
  1009: "The PEXX access token expired.",
  1010: "The PEXX refresh token expired.",
  1012: "PEXX could not verify the request signature.",
  1013: "PEXX has no payout with this reference.",
  4000: "The PEXX prefunded balance is too low for this payout.",
  4001: "PEXX rejected the amount.",
  4002: "PEXX does not support this route.",
  4004: "PEXX rejected the bank details.",
  601: "PEXX is in maintenance. Try again later.",
  9999: "PEXX had a system error.",
};

const TIMEOUT_MS = 15_000;
/** Refresh this long before the access token expires. */
const EXPIRY_MARGIN_MS = 60_000;

type Token = {
  accessToken: string;
  refreshToken: string;
  secretKey: string;
  accessExpiresAt: number;
  refreshExpiresAt: number;
};

const tokenCache = new Map<string, Token>();

/** For tests. */
export function resetPexxTokenCache(): void {
  tokenCache.clear();
}

type Envelope<T> = { code?: number | string; msg?: string; message?: string; data?: T };

export type PexxClientDeps = {
  fetchImpl?: typeof fetch;
  now?: () => number;
  nonce?: () => string;
};

export type PexxSender = Record<string, string>;
export type PexxBeneficiaryMethod = Record<string, string>;

export type CreatePayoutInput = {
  merchantReferenceId: string;
  /** Decimal string in the payout currency, e.g. "15000.00". */
  payoutAmount: string;
  payoutCurrency: string;
  deductionCurrency: string;
  transactionType?: string;
  sender: PexxSender;
  beneficiaryMethod: PexxBeneficiaryMethod;
  isRecipientSelf?: boolean;
  message?: string;
};

export type PexxPayout = {
  payoutId?: string;
  merchantReferenceId?: string;
  status?: string;
  deductionAmount?: string | number;
  deductionCurrency?: string;
  rate?: string | number;
  payoutAmount?: string | number;
  payoutCurrency?: string;
  totalFee?: string | number;
  feeCurrency?: string;
  utr?: string;
  rfiStatus?: string;
  errorPayload?: unknown;
  createdTime?: string | number;
  updatedTime?: string | number;
  completeTime?: string | number;
};

export type PexxRate = {
  sourceCurrency: string;
  targetCurrency: string;
  rate: string;
  rateTime?: string | number;
};

export function createPexxClient(config: ConfiguredPexx, deps: PexxClientDeps = {}) {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const now = deps.now ?? Date.now;
  const nonce = deps.nonce ?? pexxNonce;
  const cacheKey = `${config.apiUrl}|${config.merchantCode}`;

  async function send<T>(
    path: string,
    body: unknown,
    headers: Record<string, string>,
  ): Promise<{
    envelope: Envelope<T>;
    httpStatus: number;
    traceId: string | null;
  }> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    let response: Response;
    try {
      response = await fetchImpl(`${config.apiUrl}${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: pexxMinifyJson(body),
        signal: controller.signal,
      });
    } catch (error) {
      const aborted = error instanceof Error && error.name === "AbortError";
      throw new PexxApiError(
        aborted ? "PEXX did not answer in time." : "Could not reach PEXX.",
        null,
        null,
      );
    } finally {
      clearTimeout(timer);
    }
    const traceId = response.headers.get("X-Trace-Id");
    let envelope: Envelope<T> = {};
    try {
      envelope = (await response.json()) as Envelope<T>;
    } catch {
      if (!response.ok) {
        throw new PexxApiError(
          `PEXX answered HTTP ${response.status}.`,
          null,
          response.status,
          traceId,
        );
      }
    }
    return { envelope, httpStatus: response.status, traceId };
  }

  function codeOf(envelope: Envelope<unknown>): number | null {
    const raw = envelope.code;
    if (raw === undefined || raw === null || raw === "") return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  }

  function failure(
    envelope: Envelope<unknown>,
    httpStatus: number,
    traceId: string | null,
  ): PexxApiError {
    const code = codeOf(envelope);
    const text = (code !== null && PEXX_ERROR_TEXT[code]) || envelope.msg || envelope.message;
    return new PexxApiError(text || `PEXX answered HTTP ${httpStatus}.`, code, httpStatus, traceId);
  }

  async function tokenCall(path: string, body: Record<string, string>): Promise<Token> {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const timestamp = pexxTimestamp(now());
      const n = nonce();
      const signature = pexxRsaSign(
        pexxTokenStringToSign({
          method: "POST",
          path,
          body,
          apiKey: config.apiKey,
          merchantCode: config.merchantCode,
          timestamp,
          nonce: n,
        }),
        config.privateKey,
      );
      const { envelope, httpStatus, traceId } = await send<Record<string, unknown>>(path, body, {
        PexxApiKey: config.apiKey,
        "X-TIMESTAMP": timestamp,
        "X-NONCE": n,
        "X-SIGNATURE": signature,
      });
      const code = codeOf(envelope);
      if (code === 1012 && attempt === 0) continue;
      if (code !== 200 || httpStatus >= 400 || !envelope.data)
        throw failure(envelope, httpStatus, traceId);
      const d = envelope.data;
      const accessToken = String(d["accessToken"] ?? "");
      const secretKey = String(d["secretKey"] ?? "");
      if (!accessToken || !secretKey) {
        throw new PexxApiError("PEXX returned no access token.", code, httpStatus, traceId);
      }
      const t = now();
      return {
        accessToken,
        secretKey,
        refreshToken: String(d["refreshToken"] ?? ""),
        accessExpiresAt: t + Number(d["accessTokenExpiresIn"] ?? 0) * 1000,
        refreshExpiresAt: t + Number(d["refreshTokenExpiresIn"] ?? 0) * 1000,
      };
    }
    throw new PexxApiError("PEXX could not verify the request signature.", 1012, null);
  }

  async function token(forceNew = false): Promise<Token> {
    const cached = tokenCache.get(cacheKey);
    const t = now();
    if (!forceNew && cached && cached.accessExpiresAt - EXPIRY_MARGIN_MS > t) return cached;
    let next: Token | null = null;
    if (!forceNew && cached?.refreshToken && cached.refreshExpiresAt - EXPIRY_MARGIN_MS > t) {
      try {
        next = await tokenCall("/apis/v1/refresh-token", {
          merchantCode: config.merchantCode,
          refreshToken: cached.refreshToken,
        });
      } catch (error) {
        if (!(error instanceof PexxApiError) || (error.code !== 1010 && error.code !== 1009))
          throw error;
      }
    }
    next ??= await tokenCall("/apis/v1/access-token", {
      merchantCode: config.merchantCode,
      grantType: "client_credentials",
    });
    tokenCache.set(cacheKey, next);
    return next;
  }

  async function business<T>(path: string, body: unknown): Promise<T> {
    let tok = await token();
    let renewed = false;
    let resigned = false;
    for (;;) {
      const timestamp = pexxTimestamp(now());
      const n = nonce();
      const signature = pexxHmacSign(
        pexxBusinessStringToSign({
          method: "POST",
          path,
          accessToken: tok.accessToken,
          body,
          timestamp,
          nonce: n,
        }),
        tok.secretKey,
      );
      const { envelope, httpStatus, traceId } = await send<T>(path, body, {
        PexxApiKey: config.apiKey,
        PexxAuthorization: `Bearer ${tok.accessToken}`,
        "X-TIMESTAMP": timestamp,
        "X-NONCE": n,
        "X-SIGNATURE": signature,
      });
      const code = codeOf(envelope);
      if (code === 200 && httpStatus < 400) return envelope.data as T;
      if (!renewed && (code === 1009 || code === 1010 || httpStatus === 401)) {
        renewed = true;
        tok = await token(true);
        continue;
      }
      if (!resigned && code === 1012) {
        resigned = true;
        continue;
      }
      throw failure(envelope, httpStatus, traceId);
    }
  }

  return {
    /** Fetch (or reuse) an access token: proves the keys and signatures work. */
    async checkAuth(): Promise<{ ok: true }> {
      await token();
      return { ok: true };
    },

    /** Debits the prefunded balance synchronously; merchantReferenceId makes it idempotent. */
    async createPayout(input: CreatePayoutInput): Promise<PexxPayout> {
      const body: Record<string, unknown> = {
        merchantReferenceId: input.merchantReferenceId,
        payoutAmount: input.payoutAmount,
        deductionCurrency: input.deductionCurrency,
        transactionType: input.transactionType ?? "C2C",
        payoutCurrency: input.payoutCurrency,
        sender: input.sender,
        beneficiaryMethod: input.beneficiaryMethod,
      };
      if (input.isRecipientSelf !== undefined) body["isRecipientSelf"] = input.isRecipientSelf;
      if (input.message) body["message"] = input.message;
      return business<PexxPayout>("/apis/v1/fiat-payout/create", body);
    },

    /** The source of truth for a payout's status (webhooks only hint). */
    async queryPayouts(merchantReferenceIds: string[]): Promise<PexxPayout[]> {
      if (merchantReferenceIds.length === 0) return [];
      if (merchantReferenceIds.length > 100)
        throw new PexxApiError("At most 100 references per query.", null, null);
      const data = await business<unknown>("/apis/v1/fiat-payout/query", { merchantReferenceIds });
      if (Array.isArray(data)) return data as PexxPayout[];
      const list = (data as { list?: unknown } | null)?.list;
      return Array.isArray(list) ? (list as PexxPayout[]) : [];
    },

    async exchangeRates(targetCurrencies: string[], sourceCurrency = "USD"): Promise<PexxRate[]> {
      const data = await business<{ exchangeRates?: PexxRate[] }>("/apis/v1/exchange-rate/query", {
        sourceCurrency,
        targetCurrencys: targetCurrencies,
        transactionType: "C2C",
        scene: "OFFRAMP",
      });
      return (data?.exchangeRates ?? []).map((r) => ({ ...r, rate: String(r.rate) }));
    },
  };
}

export type PexxClient = ReturnType<typeof createPexxClient>;
