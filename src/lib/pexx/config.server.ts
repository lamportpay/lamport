/**
 * PEXX configuration (server only: the API key, private key and webhook secret never reach
 * the browser). Read inside handlers so environment changes apply per call.
 *
 * PEXX runs in TEST MODE against its sandbox only. Two things keep it out of real money:
 * - PEXX_LIVE_UNLOCKED below is false: LIVE MODE never configures PEXX, whatever the
 *   environment says. Changing it needs the owner's decision on how customer USDC reaches
 *   the PEXX prefunded balance (funding.server.ts) and an owner-approved release.
 * - Only the sandbox host is accepted while it is locked.
 */
import { currentMode } from "@/lib/app-mode.server";

import { PEXX_SUPPORTED_CURRENCIES } from "./beneficiary";

/** Owner decision needed (funding, go-live). Keep false until then. */
export const PEXX_LIVE_UNLOCKED = false;

export const PEXX_SANDBOX_URL = "https://qa.saas.pexx.com";
export const PEXX_PRODUCTION_URL = "https://saas.backend.pexx.com";

type Env = Record<string, string | undefined>;

export type PexxConfig =
  | {
      configured: true;
      apiUrl: string;
      apiKey: string;
      merchantCode: string;
      /** Single-line Base64 PKCS#8 RSA private key (never logged). */
      privateKey: string;
      /** USDC by default: what PEXX deducts from the prefunded balance. */
      deductionCurrency: string;
    }
  | { configured: false; reason: string };

/** PEXX_ENABLED=1 turns the PEXX route on (TEST MODE only). Off by default. */
export function pexxEnabled(env: Env = process.env): boolean {
  return env["PEXX_ENABLED"]?.trim() === "1";
}

/**
 * True only where the PEXX sandbox can run: TEST mode with PEXX_ENABLED=1. The admin menu
 * shows "PEXX (sandbox)" only then, so a LIVE deployment's admin looks the same as before.
 */
export function pexxTestModeOn(mode: "test" | "live", env: Env = process.env): boolean {
  return mode === "test" && pexxEnabled(env);
}

/** Payout currencies routed to PEXX: PEXX_PAYOUT_CURRENCIES (comma separated) ∩ supported. */
export function pexxPayoutCurrencies(env: Env = process.env): string[] {
  const raw = env["PEXX_PAYOUT_CURRENCIES"]?.trim();
  if (!raw) return [...PEXX_SUPPORTED_CURRENCIES];
  const wanted = raw
    .split(/[\s,]+/)
    .map((c) => c.toUpperCase())
    .filter(Boolean);
  return PEXX_SUPPORTED_CURRENCIES.filter((c) => wanted.includes(c));
}

export function getPexxConfig(env: Env = process.env): PexxConfig {
  if (!pexxEnabled(env))
    return { configured: false, reason: "PEXX is switched off (PEXX_ENABLED)." };
  const mode = currentMode().mode;
  if (mode === "live" && !PEXX_LIVE_UNLOCKED) {
    return {
      configured: false,
      reason: "PEXX runs in TEST MODE only until the owner approves it.",
    };
  }
  const apiUrl = (env["PEXX_API_URL"]?.trim() || PEXX_SANDBOX_URL).replace(/\/+$/, "");
  let host: string;
  try {
    const url = new URL(apiUrl);
    if (url.protocol !== "https:")
      return { configured: false, reason: "PEXX_API_URL must use HTTPS." };
    host = url.host;
  } catch {
    return { configured: false, reason: "PEXX_API_URL is not a valid URL." };
  }
  const sandboxHost = new URL(PEXX_SANDBOX_URL).host;
  if (host !== sandboxHost && (mode === "test" || !PEXX_LIVE_UNLOCKED)) {
    return {
      configured: false,
      reason: "TEST MODE: only the PEXX sandbox (qa.saas.pexx.com) may be called.",
    };
  }
  if (mode === "live" && host === sandboxHost) {
    return { configured: false, reason: "LIVE MODE: the PEXX sandbox is blocked." };
  }
  const apiKey = env["PEXX_API_KEY"]?.trim();
  const merchantCode = env["PEXX_MERCHANT_CODE"]?.trim();
  const privateKey = env["PEXX_PRIVATE_KEY"]?.replace(/\s+/g, "");
  if (!apiKey) return { configured: false, reason: "PEXX_API_KEY is not set." };
  if (!merchantCode) return { configured: false, reason: "PEXX_MERCHANT_CODE is not set." };
  if (!privateKey) return { configured: false, reason: "PEXX_PRIVATE_KEY is not set." };
  if (!/^[A-Za-z0-9+/]+=*$/.test(privateKey)) {
    return {
      configured: false,
      reason: "PEXX_PRIVATE_KEY must be the single-line Base64 PKCS#8 key (no PEM header).",
    };
  }
  const deductionCurrency = (env["PEXX_DEDUCTION_CURRENCY"]?.trim() || "USDC").toUpperCase();
  if (!["USD", "USDC", "USDT"].includes(deductionCurrency)) {
    return { configured: false, reason: "PEXX_DEDUCTION_CURRENCY must be USD, USDC or USDT." };
  }
  return { configured: true, apiUrl, apiKey, merchantCode, privateKey, deductionCurrency };
}

/** Signing secret (`whsec_…`) PEXX issues for our webhook endpoint. */
export function getPexxWebhookSecret(env: Env = process.env): string | null {
  return env["PEXX_WEBHOOK_SECRET"]?.trim() || null;
}

/** A secret-free summary for the status endpoint and the admin page. */
export function pexxSetupReport(env: Env = process.env) {
  const config = getPexxConfig(env);
  return {
    enabled: pexxEnabled(env),
    configured: config.configured,
    reason: config.configured ? null : config.reason,
    environment: config.configured
      ? config.apiUrl === PEXX_SANDBOX_URL
        ? "sandbox"
        : "production"
      : null,
    webhookSecretSet: Boolean(getPexxWebhookSecret(env)),
    senderProfileKeySet: Boolean(env["SENDER_PROFILE_ENCRYPTION_KEY"]?.trim()),
    payoutCurrencies: pexxPayoutCurrencies(env),
  };
}
