/**
 * PEXX payout statuses and how LamportPay records them.
 *
 * PEXX's TransactionStatus enumeration (docs.pexx.com, "Enumeration", read 17 Dec 2026):
 * INIT, WAIT_SEND, PENDING, SENDING (all still processing), PAID, CANCELLED (funds return to
 * the prefunded balance), UNKNOWN. The payout.updated webhook also lists REVERSED (a rollback
 * when PEXX cannot confirm success at the bank). The query API is the source of truth.
 *
 * Our own row adds two states around the PEXX call: `creating` (row stored, PEXX not yet
 * answered) and `create_failed` (PEXX refused the payout, nothing was debited).
 */
export const PEXX_PAYOUT_STATES = [
  "creating",
  "processing",
  "unknown",
  "paid",
  "cancelled",
  "reversed",
  "create_failed",
] as const;

export type PexxPayoutState = (typeof PEXX_PAYOUT_STATES)[number];

export const TERMINAL_PEXX_STATES: ReadonlySet<PexxPayoutState> = new Set([
  "paid",
  "cancelled",
  "reversed",
  "create_failed",
]);

export function isPexxPayoutState(value: unknown): value is PexxPayoutState {
  return typeof value === "string" && (PEXX_PAYOUT_STATES as readonly string[]).includes(value);
}

/** PEXX's status string → our state. An unrecognised value is `unknown` (needs a look). */
export function fromPexxStatus(status: string | null | undefined): PexxPayoutState {
  switch ((status ?? "").trim().toUpperCase()) {
    case "INIT":
    case "WAIT_SEND":
    case "PENDING":
    case "SENDING":
      return "processing";
    case "PAID":
      return "paid";
    case "CANCELLED":
    case "CANCELED":
      return "cancelled";
    case "REVERSED":
      return "reversed";
    default:
      return "unknown";
  }
}

const RANK: Record<PexxPayoutState, number> = {
  creating: 0,
  processing: 1,
  unknown: 1,
  paid: 2,
  cancelled: 2,
  reversed: 3,
  create_failed: 2,
};

/**
 * Forward-only: a status never moves back (deliveries arrive out of order). `processing` and
 * `unknown` may swap while the payout is open. A terminal state stays, with one exception:
 * `paid → reversed`, because PEXX reverses a payout it later cannot confirm at the bank.
 */
export function canMovePexxState(from: PexxPayoutState, to: PexxPayoutState): boolean {
  if (from === to) return false;
  if (from === "paid" && to === "reversed") return true;
  if (TERMINAL_PEXX_STATES.has(from)) return false;
  return RANK[to] >= RANK[from];
}
