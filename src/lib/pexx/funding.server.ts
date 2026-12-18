/**
 * STUB — how customer USDC reaches the PEXX prefunded balance is the OWNER'S open decision
 * (handoff, section 5). Nothing here designs it.
 *
 * PEXX debits our prefunded balance the moment a payout is created. In LamportPay today the
 * customer's USDC goes from their own wallet to the Stables deposit address. For PEXX there
 * is no agreed way yet for that USDC to top up the PEXX balance, so:
 * - TEST MODE (PEXX sandbox): funding is SIMULATED. The sandbox balance is test money and
 *   the payout row is marked funding_status = "simulated".
 * - LIVE MODE: refused. PEXX cannot run with real money until the owner decides and this
 *   function is replaced in a reviewed change.
 */
import { PaymentError } from "@/lib/payments/errors";

export type PexxFundingStatus = "simulated";

export function pexxFundingFor(mode: "test" | "live"): { status: PexxFundingStatus; note: string } {
  if (mode !== "test") {
    throw new PaymentError(
      "PEXX payouts are not available with real money yet. How customer funds reach the PEXX balance is still to be decided.",
      503,
      "pexx_funding_not_designed",
    );
  }
  return {
    status: "simulated",
    note: "TEST MODE: the PEXX sandbox balance is used; no customer funds move.",
  };
}
