/**
 * PEXX payouts, TEST MODE (sandbox) only. Everything takes its dependencies (store, client,
 * mode, encryption key) so it is tested without a database or network; the API routes pass
 * the real ones (deps.server.ts).
 *
 * Status rule (as with Stables, D-7): PEXX's query API is the source of truth. A webhook only
 * tells us to look; a payout becomes final only after the query confirms it.
 */
import { randomUUID } from "node:crypto";

import { PaymentError } from "@/lib/payments/errors";

import { beneficiarySummary, buildBeneficiaryMethod, validateBeneficiary } from "./beneficiary";
import { PexxApiError, type PexxClient, type PexxPayout } from "./client.server";
import { pexxFundingFor } from "./funding.server";
import { decryptSenderProfile, encryptSenderProfile } from "./profile-crypto.server";
import { payoutProviderFor } from "./routing";
import {
  buildPexxSender,
  fieldsPresent,
  missingSenderFields,
  type SenderProfile,
  type SenderProfileUpdate,
} from "./sender";
import {
  canMovePexxState,
  fromPexxStatus,
  TERMINAL_PEXX_STATES,
  type PexxPayoutState,
} from "./status";
import type { PexxPayoutRow, PexxStore } from "./store";

export type PexxDeps = {
  store: PexxStore;
  /** Null when PEXX is not configured (reason in `unavailableReason`). */
  client: PexxClient | null;
  unavailableReason?: string;
  mode: "test" | "live";
  pexxEnabled: boolean;
  pexxCurrencies: readonly string[];
  deductionCurrency: string;
  /** SENDER_PROFILE_ENCRYPTION_KEY, or null when it is not set. */
  profileKey: Buffer | null;
  now?: () => Date;
};

const nowIso = (deps: PexxDeps) => (deps.now ? deps.now() : new Date()).toISOString();

function requireClient(deps: PexxDeps): PexxClient {
  if (deps.mode !== "test") {
    throw new PaymentError("PEXX runs in TEST MODE only for now.", 403, "pexx_test_only");
  }
  if (!deps.client) {
    throw new PaymentError(
      deps.unavailableReason ?? "PEXX is not set up on this deployment.",
      503,
      "pexx_not_configured",
    );
  }
  return deps.client;
}

function requireKey(deps: PexxDeps): Buffer {
  if (!deps.profileKey) {
    throw new PaymentError(
      "Saved sender details are not set up on this deployment.",
      503,
      "sender_profile_key_missing",
    );
  }
  return deps.profileKey;
}

function pexxErrorToPayment(error: PexxApiError): PaymentError {
  return new PaymentError(error.message, 502, "pexx_error", {
    reason: error.code !== null ? `PEXX code ${error.code}` : undefined,
  });
}

// ---------------------------------------------------------------- sender details

/** What the user sees of their saved details: the ID number masked to its last 4. */
export type SenderProfileView = {
  profile: Omit<SenderProfile, "idValue">;
  idValueLast4: string | null;
  fieldsPresent: string[];
  updatedAt: string | null;
};

async function loadProfile(
  userId: string,
  deps: PexxDeps,
): Promise<{ profile: SenderProfile; updatedAt: string | null }> {
  const stored = await deps.store.getSenderProfile(userId);
  if (!stored) return { profile: {}, updatedAt: null };
  try {
    const profile = decryptSenderProfile(
      stored.ciphertext,
      userId,
      requireKey(deps),
    ) as SenderProfile;
    return { profile: profile ?? {}, updatedAt: stored.updated_at };
  } catch (error) {
    if (error instanceof PaymentError) throw error;
    console.error("[pexx] sender profile could not be decrypted for a user");
    throw new PaymentError(
      "Your saved sender details could not be read. Enter them again.",
      409,
      "sender_profile_unreadable",
    );
  }
}

function view(profile: SenderProfile, updatedAt: string | null): SenderProfileView {
  const { idValue, ...rest } = profile;
  return {
    profile: rest,
    idValueLast4: idValue ? idValue.slice(-4) : null,
    fieldsPresent: fieldsPresent(profile),
    updatedAt,
  };
}

export async function getSenderProfileView(
  userId: string,
  deps: PexxDeps,
): Promise<SenderProfileView> {
  requireKey(deps);
  const { profile, updatedAt } = await loadProfile(userId, deps);
  return view(profile, updatedAt);
}

/** Merge `update` into the saved details (fields left out are kept) and store them encrypted. */
export async function saveSenderProfile(
  userId: string,
  update: SenderProfileUpdate,
  deps: PexxDeps,
): Promise<SenderProfileView> {
  const key = requireKey(deps);
  const { profile } = await loadProfile(userId, deps);
  const merged: SenderProfile = { ...profile, ...(update as SenderProfile) };
  await deps.store.saveSenderProfile(
    userId,
    encryptSenderProfile(merged, userId, key),
    fieldsPresent(merged),
  );
  return view(merged, nowIso(deps));
}

/** The fields a payout in `currency` still needs from this user (what the form asks once). */
export async function senderFieldsNeeded(userId: string, currency: string, deps: PexxDeps) {
  requireKey(deps);
  const { profile } = await loadProfile(userId, deps);
  const missing = missingSenderFields(profile, currency);
  if (missing === null) {
    throw new PaymentError(
      `${currency} payouts through PEXX are not set up.`,
      400,
      "pexx_currency_unsupported",
    );
  }
  return { currency: currency.toUpperCase(), missing };
}

// ---------------------------------------------------------------- payouts

export type StartPexxPayoutInput = {
  country: string;
  payoutCurrency: string;
  /** Amount the beneficiary receives, in the payout currency (decimal string). */
  payoutAmount: string;
  beneficiary: Record<string, string>;
  isRecipientSelf?: boolean;
};

/** The user-facing view of a payout row (no internal error detail). */
export type PexxPayoutView = {
  id: string;
  state: PexxPayoutState;
  reference: string;
  country: string;
  payoutCurrency: string;
  payoutAmount: string;
  deductionCurrency: string;
  deductionAmount: string | null;
  rate: string | null;
  totalFee: string | null;
  feeCurrency: string | null;
  pexxStatus: string | null;
  beneficiaryName: string;
  beneficiaryLast4: string | null;
  fundingStatus: string;
  error: string | null;
  createdAt: string;
  completedAt: string | null;
};

export function payoutView(row: PexxPayoutRow): PexxPayoutView {
  return {
    id: row.id,
    state: row.state,
    reference: row.merchant_reference_id,
    country: row.country,
    payoutCurrency: row.payout_currency,
    payoutAmount: row.payout_amount,
    deductionCurrency: row.deduction_currency,
    deductionAmount: row.deduction_amount,
    rate: row.rate,
    totalFee: row.total_fee,
    feeCurrency: row.fee_currency,
    pexxStatus: row.pexx_status,
    beneficiaryName: row.beneficiary_name,
    beneficiaryLast4: row.beneficiary_last4,
    fundingStatus: row.funding_status,
    error: row.error_message,
    createdAt: row.created_at,
    completedAt: row.completed_at,
  };
}

const str = (v: unknown): string | null =>
  v === undefined || v === null || v === "" ? null : String(v);
/** A plain decimal string the database accepts, else null (the raw value stays in the event log). */
const decimal = (v: unknown): string | null => {
  const s = str(v)?.trim() ?? null;
  return s && /^[0-9]{1,24}(\.[0-9]{1,12})?$/.test(s) ? s : null;
};

/** Fields PEXX reported for a payout, as a row patch. */
function patchFrom(p: PexxPayout, state: PexxPayoutState, at: string) {
  return {
    state,
    pexx_payout_id: str(p.payoutId),
    pexx_status: str(p.status),
    deduction_amount: decimal(p.deductionAmount),
    rate: decimal(p.rate),
    total_fee: decimal(p.totalFee),
    fee_currency: str(p.feeCurrency),
    utr: str(p.utr),
    last_synced_at: at,
    ...(TERMINAL_PEXX_STATES.has(state) ? { completed_at: at } : {}),
  };
}

export async function startPexxTestPayout(
  userId: string,
  input: StartPexxPayoutInput,
  deps: PexxDeps,
): Promise<PexxPayoutView> {
  const client = requireClient(deps);
  const currency = input.payoutCurrency.trim().toUpperCase();
  const route = payoutProviderFor(
    { country: input.country, currency },
    { mode: deps.mode, pexxEnabled: deps.pexxEnabled, pexxCurrencies: deps.pexxCurrencies },
  );
  if (route.provider !== "pexx") {
    throw new PaymentError(
      `This payout goes through Stables: ${route.reason}`,
      400,
      "pexx_not_routed",
    );
  }
  if (!/^\d{1,12}(\.\d{1,2})?$/.test(input.payoutAmount) || Number(input.payoutAmount) <= 0) {
    throw new PaymentError(
      "Enter an amount above zero with at most 2 decimals.",
      400,
      "pexx_amount_invalid",
    );
  }

  const issues = validateBeneficiary(currency, input.beneficiary);
  if (issues.length > 0) {
    throw new PaymentError("Check the bank details.", 400, "pexx_beneficiary_invalid", {
      fields: issues.map((i) => ({ field: i.field, message: i.message })),
    });
  }

  const key = requireKey(deps);
  void key;
  const { profile } = await loadProfile(userId, deps);
  const missing = missingSenderFields(profile, currency);
  if (missing === null) {
    throw new PaymentError(
      `${currency} payouts through PEXX are not set up.`,
      400,
      "pexx_currency_unsupported",
    );
  }
  if (missing.length > 0) {
    throw new PaymentError("Some sender details are still needed.", 400, "sender_details_missing", {
      fields: missing.map((field) => ({ field, message: "Required for this currency." })),
    });
  }

  // Owner decision pending: how customer USDC reaches the PEXX balance. TEST MODE simulates it.
  const funding = pexxFundingFor(deps.mode);

  const id = randomUUID();
  const summary = beneficiarySummary(currency, input.beneficiary);
  let row = await deps.store.insertPayout({
    id,
    user_id: userId,
    mode: deps.mode,
    state: "creating",
    merchant_reference_id: `LP-${id}`,
    country: input.country.trim().toUpperCase(),
    payout_currency: currency,
    payout_amount: input.payoutAmount,
    deduction_currency: deps.deductionCurrency,
    deduction_amount: null,
    rate: null,
    total_fee: null,
    fee_currency: null,
    pexx_payout_id: null,
    pexx_status: null,
    utr: null,
    beneficiary_name: summary.name,
    beneficiary_last4: summary.account_last4,
    funding_status: funding.status,
    error_code: null,
    error_message: null,
  });
  await deps.store.addEvent(row.id, "created", { funding: funding.status, currency });

  try {
    const result = await client.createPayout({
      merchantReferenceId: row.merchant_reference_id,
      payoutAmount: input.payoutAmount,
      payoutCurrency: currency,
      deductionCurrency: deps.deductionCurrency,
      sender: buildPexxSender(profile, currency),
      beneficiaryMethod: buildBeneficiaryMethod(currency, input.beneficiary),
      isRecipientSelf: input.isRecipientSelf,
    });
    const state = fromPexxStatus(result.status);
    const at = nowIso(deps);
    row = (await deps.store.updatePayout(row.id, "creating", patchFrom(result, state, at))) ?? row;
    await deps.store.addEvent(row.id, "pexx_created", {
      status: str(result.status),
      state,
      deduction: str(result.deductionAmount),
      rate: str(result.rate),
      fee: str(result.totalFee),
    });
  } catch (error) {
    if (!(error instanceof PexxApiError)) throw error;
    // No business code: the request may or may not have reached PEXX. Keep it "unknown" and
    // let the query (sync / reconcile) settle it; merchantReferenceId makes a retry safe.
    const state: PexxPayoutState = error.code === null ? "unknown" : "create_failed";
    const at = nowIso(deps);
    row =
      (await deps.store.updatePayout(row.id, "creating", {
        state,
        error_code: error.code !== null ? String(error.code) : "transport",
        error_message: error.message,
        last_synced_at: at,
        ...(state === "create_failed" ? { completed_at: at } : {}),
      })) ?? row;
    await deps.store.addEvent(row.id, "pexx_create_error", {
      code: error.code,
      http: error.httpStatus,
      trace: error.traceId,
    });
  }
  return payoutView(row);
}

/**
 * Ask PEXX for the payout's current status and move the row forward if it changed.
 * Returns the row as it now stands.
 */
export async function syncPexxPayout(row: PexxPayoutRow, deps: PexxDeps): Promise<PexxPayoutRow> {
  if (TERMINAL_PEXX_STATES.has(row.state) && row.state !== "paid") return row;
  const client = requireClient(deps);
  const [found] = await client.queryPayouts([row.merchant_reference_id]);
  const at = nowIso(deps);
  if (!found) {
    // Never reached PEXX: an "unknown" create that PEXX has no record of failed.
    if (row.state === "unknown" || row.state === "creating") {
      const failed = await deps.store.updatePayout(row.id, row.state, {
        state: "create_failed",
        error_message: row.error_message ?? "PEXX has no record of this payout.",
        last_synced_at: at,
        completed_at: at,
      });
      if (failed) await deps.store.addEvent(row.id, "sync_not_found", {});
      return failed ?? row;
    }
    await deps.store.touchSynced(row.id);
    return row;
  }
  const next = fromPexxStatus(found.status);
  if (next === row.state || !canMovePexxState(row.state, next)) {
    await deps.store.touchSynced(row.id);
    return row;
  }
  const moved = await deps.store.updatePayout(row.id, row.state, patchFrom(found, next, at));
  if (moved)
    await deps.store.addEvent(row.id, "state", {
      from: row.state,
      to: next,
      pexx: str(found.status),
    });
  return moved ?? (await deps.store.getPayout(row.id)) ?? row;
}

export async function getUserPayout(userId: string, id: string, deps: PexxDeps, sync = true) {
  const row = await deps.store.getPayout(id);
  if (!row || row.user_id !== userId) throw new PaymentError("Payout not found.", 404, "not_found");
  if (!sync || TERMINAL_PEXX_STATES.has(row.state) || !deps.client) return payoutView(row);
  try {
    return payoutView(await syncPexxPayout(row, deps));
  } catch (error) {
    if (error instanceof PexxApiError) return payoutView(row);
    throw error;
  }
}

export async function listUserPayouts(userId: string, deps: PexxDeps) {
  return (await deps.store.listPayoutsForUser(userId, 20)).map(payoutView);
}

export async function getPexxRate(currency: string, deps: PexxDeps) {
  const client = requireClient(deps);
  try {
    const [rate] = await client.exchangeRates([currency.toUpperCase()]);
    if (!rate) throw new PaymentError(`PEXX gave no rate for ${currency}.`, 502, "pexx_no_rate");
    return { source: rate.sourceCurrency, target: rate.targetCurrency, rate: rate.rate };
  } catch (error) {
    if (error instanceof PexxApiError) throw pexxErrorToPayment(error);
    throw error;
  }
}

export async function checkPexxConnection(deps: PexxDeps) {
  const client = requireClient(deps);
  try {
    await client.checkAuth();
    return { ok: true as const };
  } catch (error) {
    if (error instanceof PexxApiError) return { ok: false as const, error: error.message };
    throw error;
  }
}

// ---------------------------------------------------------------- webhook

export type PexxWebhookEvent = {
  id: string;
  type: string;
  data: { merchantReferenceId?: string; payoutId?: string; status?: string };
};

export type WebhookOutcome = "synced" | "ignored_type" | "unknown_reference" | "not_test";

/** Apply one verified, claimed webhook delivery. Throws to have PEXX retry it. */
export async function processPexxWebhookEvent(
  event: PexxWebhookEvent,
  deps: PexxDeps,
): Promise<WebhookOutcome> {
  if (event.type !== "payout.updated") return "ignored_type";
  const ref = event.data.merchantReferenceId;
  if (!ref) return "unknown_reference";
  const row = await deps.store.getPayoutByReference(ref);
  if (!row) return "unknown_reference";
  if (row.mode !== "test") return "not_test";
  await deps.store.addEvent(row.id, "webhook", { event: event.id, hint: str(event.data.status) });
  await syncPexxPayout(row, deps);
  return "synced";
}

/** Reconcile job: re-query open payouts (missed webhooks, "unknown" creates). */
export async function reconcilePexxPayouts(deps: PexxDeps, limit = 25) {
  if (!deps.client || deps.mode !== "test") return { checked: 0, moved: 0, errors: 0 };
  const open = await deps.store.listOpenPayouts(limit);
  let moved = 0;
  let errors = 0;
  for (const row of open) {
    try {
      const after = await syncPexxPayout(row, deps);
      if (after.state !== row.state) moved += 1;
    } catch (error) {
      errors += 1;
      console.error(
        "[pexx] reconcile failed for",
        row.merchant_reference_id,
        error instanceof Error ? error.message : error,
      );
    }
  }
  return { checked: open.length, moved, errors };
}

// ---------------------------------------------------------------- route guard

/** Every PEXX customer route: TEST MODE and PEXX switched on, else nothing runs. */
export function requirePexxTestRoute(deps: Pick<PexxDeps, "mode" | "pexxEnabled">): void {
  if (deps.mode !== "test") {
    throw new PaymentError("PEXX runs in TEST MODE only for now.", 403, "pexx_test_only");
  }
  if (!deps.pexxEnabled) {
    throw new PaymentError("PEXX is switched off on this deployment.", 503, "pexx_disabled");
  }
}
