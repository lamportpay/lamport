import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { currentMode } from "@/lib/app-mode.server";
import { runAfterResponse } from "@/lib/after-response.server";
import { allowShared, clientKey } from "@/lib/payments/rate-limit.server";
import { getPexxWebhookSecret, pexxEnabled } from "@/lib/pexx/config.server";
import { pexxDeps } from "@/lib/pexx/deps.server";
import { processPexxWebhookEvent } from "@/lib/pexx/service.server";
import { verifyPexxWebhook } from "@/lib/pexx/signing";
import { supabasePexxStore } from "@/lib/pexx/store.server";

/** PEXX events are small JSON documents; anything larger is refused unread. */
const MAX_WEBHOOK_BYTES = 64 * 1024;

const Envelope = z
  .object({
    id: z.string().min(1).max(200),
    type: z.string().min(1).max(100),
    data: z
      .object({
        merchantReferenceId: z.string().max(64).optional(),
        payoutId: z.string().max(100).optional(),
        status: z.string().max(40).optional(),
      })
      .passthrough()
      .default({}),
  })
  .passthrough();

const reply = (body: Record<string, unknown>, status = 200) => Response.json(body, { status });

async function apply(event: z.infer<typeof Envelope>): Promise<void> {
  const deps = pexxDeps();
  try {
    const outcome = await processPexxWebhookEvent(
      { id: event.id, type: event.type, data: event.data },
      deps,
    );
    await deps.store.finishWebhookEvent(event.id, null);
    console.info(JSON.stringify({ event: "pexx_webhook_applied", id: event.id, outcome }));
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown error";
    console.error(`[pexx-webhook] ${event.id} failed: ${message}`);
    await deps.store.finishWebhookEvent(event.id, message).catch(() => undefined);
  }
}

/**
 * POST /api/public/pexx-webhook (PEXX `payout.updated`, signed with HMAC-SHA256)
 *
 * TEST MODE only. Verifies `X-Webhook-Signature` (sha256=hex of `${timestamp}.${rawBody}`,
 * 5-minute tolerance) against PEXX_WEBHOOK_SECRET, stores the delivery once per event id and
 * answers 200 at once; the payout is then re-read from PEXX's query API (the webhook is only
 * a hint). 401 bad signature; 503 no secret set or PEXX switched off (PEXX retries).
 */
export const Route = createFileRoute("/api/public/pexx-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const length = Number(request.headers.get("content-length") ?? "0");
        if (Number.isFinite(length) && length > MAX_WEBHOOK_BYTES) {
          return reply({ error: "Payload too large." }, 413);
        }
        if (!(await allowShared("pexx-webhook", clientKey(request, null), 300))) {
          return reply({ error: "Too many requests." }, 429);
        }
        if (currentMode().mode !== "test" || !pexxEnabled()) {
          return reply({ error: "PEXX webhooks are not accepted on this deployment." }, 503);
        }
        const secret = getPexxWebhookSecret();
        const eventId = request.headers.get("X-Webhook-Event-Id");
        if (!secret) {
          console.warn(`[pexx-webhook] refused ${eventId}: no PEXX_WEBHOOK_SECRET is set`);
          return reply({ error: "Webhook verification is not configured." }, 503);
        }
        const rawBody = await request.text();
        if (rawBody.length > MAX_WEBHOOK_BYTES) return reply({ error: "Payload too large." }, 413);
        const verification = verifyPexxWebhook(
          rawBody,
          request.headers.get("X-Webhook-Timestamp"),
          request.headers.get("X-Webhook-Signature"),
          secret,
        );
        if (!verification.ok) {
          console.warn(`[pexx-webhook] refused ${eventId}: ${verification.reason}`);
          return reply({ error: verification.reason }, 401);
        }
        let event: z.infer<typeof Envelope>;
        try {
          const parsed = Envelope.safeParse(JSON.parse(rawBody));
          if (!parsed.success) return reply({ error: "Unexpected event shape." }, 400);
          event = parsed.data;
        } catch {
          return reply({ error: "Invalid JSON body." }, 400);
        }
        let claim: Awaited<ReturnType<ReturnType<typeof supabasePexxStore>["claimWebhookEvent"]>>;
        try {
          claim = await supabasePexxStore().claimWebhookEvent(
            event.id,
            event.type,
            event.data.merchantReferenceId ?? null,
          );
        } catch (error) {
          console.error(`[pexx-webhook] could not store ${event.id}`, error);
          return reply({ error: "Could not store the event." }, 500);
        }
        console.info(
          JSON.stringify({ event: "pexx_webhook_received", id: event.id, type: event.type, claim }),
        );
        if (claim === "duplicate") return reply({ received: true, duplicate: true });
        runAfterResponse(request, apply(event));
        return reply({ received: true });
      },
    },
  },
});
