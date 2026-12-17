/**
 * What the PEXX service needs from storage. The service takes this interface so tests run
 * against an in-memory store; store.server.ts is the Supabase implementation.
 */
import type { PexxPayoutState } from "./status";

export type PexxPayoutRow = {
  id: string;
  user_id: string;
  mode: "test" | "live";
  state: PexxPayoutState;
  merchant_reference_id: string;
  country: string;
  payout_currency: string;
  payout_amount: string;
  deduction_currency: string;
  deduction_amount: string | null;
  rate: string | null;
  total_fee: string | null;
  fee_currency: string | null;
  pexx_payout_id: string | null;
  pexx_status: string | null;
  utr: string | null;
  beneficiary_name: string;
  beneficiary_last4: string | null;
  funding_status: string;
  error_code: string | null;
  error_message: string | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
  last_synced_at: string | null;
};

export type NewPexxPayout = Omit<
  PexxPayoutRow,
  "created_at" | "updated_at" | "completed_at" | "last_synced_at"
>;

export type PexxPayoutPatch = Partial<
  Omit<PexxPayoutRow, "id" | "user_id" | "mode" | "merchant_reference_id" | "created_at">
>;

export type WebhookClaim = "new" | "retry" | "duplicate";

export interface PexxStore {
  insertPayout(row: NewPexxPayout): Promise<PexxPayoutRow>;
  /** Updates only while the row is still in `fromState` (optimistic); null when it moved. */
  updatePayout(
    id: string,
    fromState: PexxPayoutState,
    patch: PexxPayoutPatch,
  ): Promise<PexxPayoutRow | null>;
  touchSynced(id: string): Promise<void>;
  getPayout(id: string): Promise<PexxPayoutRow | null>;
  getPayoutByReference(merchantReferenceId: string): Promise<PexxPayoutRow | null>;
  listPayoutsForUser(userId: string, limit: number): Promise<PexxPayoutRow[]>;
  /** Payouts not yet final, oldest sync first (for the reconcile job). */
  listOpenPayouts(limit: number): Promise<PexxPayoutRow[]>;
  addEvent(payoutId: string, kind: string, detail: Record<string, unknown>): Promise<void>;
  claimWebhookEvent(
    eventId: string,
    eventType: string,
    reference: string | null,
  ): Promise<WebhookClaim>;
  finishWebhookEvent(eventId: string, error: string | null): Promise<void>;
  getSenderProfile(userId: string): Promise<{ ciphertext: string; updated_at: string } | null>;
  saveSenderProfile(userId: string, ciphertext: string, fields: string[]): Promise<void>;
}
