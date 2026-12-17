/**
 * Server functions for Admin → PEXX payouts (TEST MODE sandbox): setup on this deployment
 * (no secret values), the per-country routing it produces, and recent PEXX payouts with their
 * history. Checks the admin role server-side and reads through the admin's own session, so
 * RLS (admins only) applies. Beneficiaries show as name + last 4; sender details are never read.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAdminSession as requireAdmin } from "@/lib/admin-guard";
import { currentMode } from "@/lib/app-mode.server";
import {
  pexxEnabled,
  pexxPayoutCurrencies,
  pexxSetupReport,
  pexxTestModeOn,
} from "@/lib/pexx/config.server";
import { routingTable } from "@/lib/pexx/routing-table";

const PAYOUT_LIMIT = 100;

/** Whether the admin menu shows "PEXX (sandbox)": TEST mode with PEXX switched on. */
export const getPexxAdminNav = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireAdmin(context);
    return { show: pexxTestModeOn(currentMode().mode) };
  });

export const getPexxAdminOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireAdmin(context);
    const mode = currentMode().mode;
    const [payouts, webhooks] = await Promise.all([
      context.supabase
        .from("pexx_payouts")
        .select(
          "id, user_id, state, merchant_reference_id, country, payout_currency, payout_amount, deduction_currency, deduction_amount, total_fee, fee_currency, pexx_status, beneficiary_name, beneficiary_last4, funding_status, error_code, error_message, created_at, completed_at, last_synced_at",
        )
        .order("created_at", { ascending: false })
        .limit(PAYOUT_LIMIT),
      context.supabase
        .from("pexx_webhook_events")
        .select("event_id, event_type, merchant_reference_id, status, last_error, received_at")
        .order("received_at", { ascending: false })
        .limit(20),
    ]);
    // The tables arrive with the PEXX migration; before it is applied the page says so.
    const missingTables = Boolean(payouts.error || webhooks.error);
    return {
      mode,
      setup: pexxSetupReport(),
      routing: routingTable({
        mode,
        pexxEnabled: pexxEnabled(),
        pexxCurrencies: pexxPayoutCurrencies(),
      }),
      tablesReady: !missingTables,
      payouts: payouts.data ?? [],
      webhooks: webhooks.data ?? [],
    };
  });

export const getPexxPayoutEvents = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).strict().parse(input))
  .handler(async ({ context, data: { id } }) => {
    await requireAdmin(context);
    const { data, error } = await context.supabase
      .from("pexx_payout_events")
      .select("id, kind, detail, created_at")
      .eq("payout_id", id)
      .order("created_at", { ascending: true })
      .limit(100);
    if (error) throw new Error("Could not load the payout history.");
    return data ?? [];
  });
