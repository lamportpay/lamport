/** Supabase implementation of PexxStore (service role; server only). */
import { supabaseAdmin } from "@/integrations/supabase/client.server";

import type {
  NewPexxPayout,
  PexxPayoutPatch,
  PexxPayoutRow,
  PexxStore,
  WebhookClaim,
} from "./store";

const OPEN_STATES = ["creating", "processing", "unknown"];
/** A webhook row left "processing" this long is treated as a failed attempt (retry). */
const STALE_PROCESSING_MS = 5 * 60 * 1000;

function fail(context: string, error: { message: string } | null): never {
  throw new Error(`[pexx] ${context}: ${error?.message ?? "unknown error"}`);
}

export function supabasePexxStore(): PexxStore {
  const db = supabaseAdmin;
  return {
    async insertPayout(row: NewPexxPayout) {
      const { data, error } = await db.from("pexx_payouts").insert(row).select("*").single();
      if (error || !data) fail("insert payout", error);
      return data as PexxPayoutRow;
    },
    async updatePayout(id, fromState, patch: PexxPayoutPatch) {
      const { data, error } = await db
        .from("pexx_payouts")
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq("id", id)
        .eq("state", fromState)
        .select("*")
        .maybeSingle();
      if (error) fail("update payout", error);
      return (data as PexxPayoutRow | null) ?? null;
    },
    async touchSynced(id) {
      const { error } = await db
        .from("pexx_payouts")
        .update({ last_synced_at: new Date().toISOString() })
        .eq("id", id);
      if (error) fail("touch payout", error);
    },
    async getPayout(id) {
      const { data, error } = await db.from("pexx_payouts").select("*").eq("id", id).maybeSingle();
      if (error) fail("get payout", error);
      return (data as PexxPayoutRow | null) ?? null;
    },
    async getPayoutByReference(ref) {
      const { data, error } = await db
        .from("pexx_payouts")
        .select("*")
        .eq("merchant_reference_id", ref)
        .maybeSingle();
      if (error) fail("get payout by reference", error);
      return (data as PexxPayoutRow | null) ?? null;
    },
    async listPayoutsForUser(userId, limit) {
      const { data, error } = await db
        .from("pexx_payouts")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(limit);
      if (error) fail("list payouts", error);
      return (data ?? []) as PexxPayoutRow[];
    },
    async listOpenPayouts(limit) {
      const { data, error } = await db
        .from("pexx_payouts")
        .select("*")
        .in("state", OPEN_STATES)
        .order("last_synced_at", { ascending: true, nullsFirst: true })
        .limit(limit);
      if (error) fail("list open payouts", error);
      return (data ?? []) as PexxPayoutRow[];
    },
    async addEvent(payoutId, kind, detail) {
      const { error } = await db
        .from("pexx_payout_events")
        .insert({ payout_id: payoutId, kind, detail: detail as never });
      if (error) fail("add event", error);
    },
    async claimWebhookEvent(eventId, eventType, reference): Promise<WebhookClaim> {
      const { data: inserted, error } = await db
        .from("pexx_webhook_events")
        .upsert(
          {
            event_id: eventId,
            event_type: eventType,
            merchant_reference_id: reference,
            status: "processing",
          },
          { onConflict: "event_id", ignoreDuplicates: true },
        )
        .select("event_id");
      if (error) fail("claim webhook", error);
      if (inserted && inserted.length > 0) return "new";
      const { data: existing, error: readError } = await db
        .from("pexx_webhook_events")
        .select("status, updated_at")
        .eq("event_id", eventId)
        .maybeSingle();
      if (readError) fail("read webhook", readError);
      if (!existing) return "retry";
      if (existing.status === "processed") return "duplicate";
      const stale = Date.now() - Date.parse(existing.updated_at) > STALE_PROCESSING_MS;
      if (existing.status === "failed" || stale) {
        const { data: reclaimed } = await db
          .from("pexx_webhook_events")
          .update({ status: "processing", updated_at: new Date().toISOString() })
          .eq("event_id", eventId)
          .eq("status", existing.status)
          .select("event_id");
        return reclaimed && reclaimed.length > 0 ? "retry" : "duplicate";
      }
      return "duplicate";
    },
    async finishWebhookEvent(eventId, errorText) {
      const { error } = await db
        .from("pexx_webhook_events")
        .update({
          status: errorText ? "failed" : "processed",
          last_error: errorText ? errorText.slice(0, 500) : null,
          updated_at: new Date().toISOString(),
        })
        .eq("event_id", eventId);
      if (error) fail("finish webhook", error);
    },
    async getSenderProfile(userId) {
      const { data, error } = await db
        .from("payout_sender_profiles")
        .select("ciphertext, updated_at")
        .eq("user_id", userId)
        .maybeSingle();
      if (error) fail("get sender profile", error);
      return data ?? null;
    },
    async saveSenderProfile(userId, ciphertext, fields) {
      const { error } = await db
        .from("payout_sender_profiles")
        .upsert(
          {
            user_id: userId,
            ciphertext,
            fields_present: fields,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id" },
        );
      if (error) fail("save sender profile", error);
    },
  };
}
