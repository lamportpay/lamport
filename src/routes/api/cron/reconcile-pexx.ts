import { createFileRoute } from "@tanstack/react-router";

import { authenticateCronRequest } from "@/lib/cron-auth.server";
import { pexxDeps } from "@/lib/pexx/deps.server";
import { reconcilePexxPayouts } from "@/lib/pexx/service.server";

async function run(request: Request): Promise<Response> {
  const denied = await authenticateCronRequest(request);
  if (denied) return denied;
  try {
    const report = await reconcilePexxPayouts(pexxDeps());
    console.info(JSON.stringify({ event: "pexx_reconciled", ...report }));
    return Response.json(report, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[pexx-reconcile] run failed", error);
    return Response.json({ error: "PEXX reconciliation failed." }, { status: 500 });
  }
}

/**
 * GET|POST /api/cron/reconcile-pexx — `Authorization: Bearer $CRON_SECRET`.
 * Re-queries PEXX for sandbox payouts that are not final (missed webhooks, timed-out creates).
 * Not scheduled in vercel.json: TEST MODE only, run by hand or add a Preview schedule later.
 */
export const Route = createFileRoute("/api/cron/reconcile-pexx")({
  server: {
    handlers: {
      GET: ({ request }) => run(request),
      POST: ({ request }) => run(request),
    },
  },
});
