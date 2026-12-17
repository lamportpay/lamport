import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { handleUserRequest, json } from "@/lib/payments/http.server";
import { USER_LIMITS } from "@/lib/payments/rate-limit.server";
import { pexxDeps } from "@/lib/pexx/deps.server";
import {
  listUserPayouts,
  requirePexxTestRoute,
  startPexxTestPayout,
} from "@/lib/pexx/service.server";

const Input = z
  .object({
    country: z.string().regex(/^[A-Za-z]{2}$/),
    payoutCurrency: z.string().regex(/^[A-Za-z]{3}$/),
    payoutAmount: z.string().regex(/^\d{1,12}(\.\d{1,2})?$/, "Amount: up to 2 decimals."),
    beneficiary: z.record(z.string().max(100), z.string().max(200)),
    isRecipientSelf: z.boolean().optional(),
  })
  .strict();

/**
 * GET  /api/pexx/payouts — the user's PEXX sandbox payouts (latest 20).
 * POST /api/pexx/payouts — send a sandbox payout through PEXX (TEST MODE; funding simulated).
 */
export const Route = createFileRoute("/api/pexx/payouts/")({
  server: {
    handlers: {
      GET: ({ request }) =>
        handleUserRequest(
          request,
          undefined,
          async (user) => {
            const deps = pexxDeps();
            requirePexxTestRoute(deps);
            return json({ payouts: await listUserPayouts(user.id, deps) });
          },
          USER_LIMITS.pexxRead,
        ),
      POST: ({ request }) =>
        handleUserRequest(
          request,
          Input,
          async (user, body) => {
            const deps = pexxDeps();
            requirePexxTestRoute(deps);
            return json(await startPexxTestPayout(user.id, body, deps), 201);
          },
          USER_LIMITS.pexxAction,
        ),
    },
  },
});
