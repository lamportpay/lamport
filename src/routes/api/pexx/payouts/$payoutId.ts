import { createFileRoute } from "@tanstack/react-router";

import { handleUserRequest, json } from "@/lib/payments/http.server";
import { USER_LIMITS } from "@/lib/payments/rate-limit.server";
import { pexxDeps } from "@/lib/pexx/deps.server";
import { getUserPayout, requirePexxTestRoute } from "@/lib/pexx/service.server";

/** GET /api/pexx/payouts/:payoutId — one payout, refreshed from PEXX's query API. */
export const Route = createFileRoute("/api/pexx/payouts/$payoutId")({
  server: {
    handlers: {
      GET: ({ request, params }) =>
        handleUserRequest(
          request,
          undefined,
          async (user) => {
            const deps = pexxDeps();
            requirePexxTestRoute(deps);
            return json(await getUserPayout(user.id, params.payoutId, deps));
          },
          USER_LIMITS.pexxRead,
        ),
    },
  },
});
