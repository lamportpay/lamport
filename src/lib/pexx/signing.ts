/**
 * PEXX request and webhook signatures (docs.pexx.com, "Authorization Introduction" and
 * "Webhooks → Overview", read 17 Dec 2026). Pure functions: no network, no environment, no
 * logging. Ported from the Persona → PEXX sandbox probe (scripts/lib/persona-pexx.mjs).
 *
 * - Token calls (access-token, refresh-token): X-SIGNATURE = Base64 SHA256withRSA over
 *   `METHOD:path:sha256(minifyJson(body)):apiKey:merchantCode:timestamp:nonce`, signed with the
 *   merchant's private key (single-line Base64 PKCS#8, no PEM header).
 * - Business calls (/apis/v1/**): X-SIGNATURE = Base64 HmacSHA512, keyed with the token call's
 *   `secretKey`, over `METHOD:path:accessToken:sha256(minifyJson(body)):timestamp:nonce`.
 * - Webhooks: X-Webhook-Signature = `sha256=` + lowercase hex HMAC-SHA256 (signing secret,
 *   `${X-Webhook-Timestamp}.${rawBody}`), timestamp in epoch milliseconds.
 */
import {
  createHash,
  createHmac,
  createPrivateKey,
  createSign,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";

/** minifyJson: top-level keys sorted, nested objects left as they are, nulls kept. */
export function pexxMinifyJson(body: unknown): string {
  if (body === undefined || body === null || body === "") return "";
  if (typeof body !== "object" || Array.isArray(body)) return JSON.stringify(body);
  const source = body as Record<string, unknown>;
  const sorted: Record<string, unknown> = {};
  for (const key of Object.keys(source).sort()) sorted[key] = source[key];
  return JSON.stringify(sorted);
}

export const sha256Hex = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");

/** Body hash as PEXX signs it: an empty body is the empty string, else sha256(minifyJson(body)). */
export function pexxBodyHash(body: unknown): string {
  const minified = pexxMinifyJson(body);
  return minified === "" ? "" : sha256Hex(minified);
}

export type TokenSigningInput = {
  method: string;
  path: string;
  body: unknown;
  apiKey: string;
  merchantCode: string;
  timestamp: string;
  nonce: string;
};

export function pexxTokenStringToSign(input: TokenSigningInput): string {
  return [
    input.method.toUpperCase(),
    input.path,
    pexxBodyHash(input.body),
    input.apiKey,
    input.merchantCode,
    input.timestamp,
    input.nonce,
  ].join(":");
}

export type BusinessSigningInput = {
  method: string;
  path: string;
  accessToken: string;
  body: unknown;
  timestamp: string;
  nonce: string;
};

export function pexxBusinessStringToSign(input: BusinessSigningInput): string {
  return [
    input.method.toUpperCase(),
    input.path,
    input.accessToken,
    pexxBodyHash(input.body),
    input.timestamp,
    input.nonce,
  ].join(":");
}

/** SHA256withRSA over the token string, Base64. `privateKeyB64` = single-line Base64 PKCS#8. */
export function pexxRsaSign(stringToSign: string, privateKeyB64: string): string {
  const key = createPrivateKey({
    key: Buffer.from(privateKeyB64.replace(/\s+/g, ""), "base64"),
    format: "der",
    type: "pkcs8",
  });
  return createSign("RSA-SHA256").update(stringToSign, "utf8").sign(key, "base64");
}

/** HmacSHA512 keyed with the token call's secretKey, Base64. */
export function pexxHmacSign(stringToSign: string, secretKey: string): string {
  return createHmac("sha512", secretKey).update(stringToSign, "utf8").digest("base64");
}

/** Unix seconds, as PEXX wants in X-TIMESTAMP. */
export const pexxTimestamp = (nowMs: number = Date.now()) => String(Math.floor(nowMs / 1000));

/** A fresh nonce per request (UUID without hyphens, 32 characters). */
export const pexxNonce = () => randomUUID().replace(/-/g, "");

// ---- Webhooks ----

/** PEXX recommends refusing deliveries more than 5 minutes from our clock. */
export const PEXX_WEBHOOK_TOLERANCE_MS = 5 * 60 * 1000;

export type PexxWebhookVerification = { ok: true } | { ok: false; reason: string };

/**
 * Verify a PEXX webhook against the raw body exactly as received. `timestampHeader` is
 * X-Webhook-Timestamp (epoch ms), `signatureHeader` is X-Webhook-Signature (`sha256=<hex>`).
 */
export function verifyPexxWebhook(
  rawBody: string,
  timestampHeader: string | null,
  signatureHeader: string | null,
  secret: string,
  nowMs: number = Date.now(),
): PexxWebhookVerification {
  if (!timestampHeader || !signatureHeader) {
    return { ok: false, reason: "Missing webhook signature headers." };
  }
  if (!/^\d{1,16}$/.test(timestampHeader)) {
    return { ok: false, reason: "Invalid X-Webhook-Timestamp." };
  }
  if (Math.abs(nowMs - Number(timestampHeader)) > PEXX_WEBHOOK_TOLERANCE_MS) {
    return { ok: false, reason: "Webhook timestamp is outside the allowed window." };
  }
  const match = /^sha256=([0-9a-fA-F]{64})$/.exec(signatureHeader.trim());
  if (!match) return { ok: false, reason: "Invalid X-Webhook-Signature." };
  const expected = createHmac("sha256", secret)
    .update(`${timestampHeader}.${rawBody}`, "utf8")
    .digest();
  const given = Buffer.from(match[1]!.toLowerCase(), "hex");
  if (given.length === expected.length && timingSafeEqual(given, expected)) return { ok: true };
  return { ok: false, reason: "Invalid webhook signature." };
}
