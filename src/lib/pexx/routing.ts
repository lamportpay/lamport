/**
 * Which payout partner pays a country/currency (agreed plan, 24 Nov 2026): PEXX for the
 * currencies it pays out, Stables for the rest. Pure: the caller passes the mode and the
 * PEXX switches, so the rule is testable and identical on the server and in the admin.
 *
 * PEXX is chosen only in TEST MODE with PEXX switched on; LIVE MODE stays on Stables until
 * the owner decides how customer USDC reaches the PEXX balance (funding.server.ts).
 */
import { payoutCurrencyFor } from "@/lib/country-currency";

export type PayoutProvider = "pexx" | "stables";

export type RoutingInput = { country: string; currency?: string | null };

export type RoutingOptions = {
  mode: "test" | "live";
  pexxEnabled: boolean;
  /** Payout currencies routed to PEXX (config.server.ts pexxPayoutCurrencies). */
  pexxCurrencies: readonly string[];
  /** Whether PEXX may run in LIVE MODE (config.server.ts PEXX_LIVE_UNLOCKED). */
  pexxLiveUnlocked?: boolean;
};

export type RoutingDecision = { provider: PayoutProvider; currency: string | null; reason: string };

export function payoutProviderFor(input: RoutingInput, options: RoutingOptions): RoutingDecision {
  const country = input.country.trim().toUpperCase();
  const currency =
    (input.currency?.trim() || payoutCurrencyFor(country) || "").toUpperCase() || null;
  if (!options.pexxEnabled)
    return { provider: "stables", currency, reason: "PEXX is switched off." };
  if (options.mode === "live" && !options.pexxLiveUnlocked) {
    return { provider: "stables", currency, reason: "PEXX is not approved for LIVE MODE." };
  }
  if (!currency)
    return { provider: "stables", currency, reason: "No payout currency for this country." };
  if (country === "CN" || currency === "CNY") {
    return { provider: "stables", currency, reason: "CNY is not offered." };
  }
  if (!options.pexxCurrencies.includes(currency)) {
    return { provider: "stables", currency, reason: `PEXX does not pay out ${currency} here.` };
  }
  return { provider: "pexx", currency, reason: `PEXX pays out ${currency}.` };
}
