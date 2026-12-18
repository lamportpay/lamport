import { createFileRoute } from "@tanstack/react-router";

import { handleUserRequest, json } from "@/lib/payments/http.server";
import { USER_LIMITS } from "@/lib/payments/rate-limit.server";
import { pexxDeps } from "@/lib/pexx/deps.server";
import { SenderProfileInput } from "@/lib/pexx/sender";
import {
  getSenderProfileView,
  requirePexxTestRoute,
  saveSenderProfile,
} from "@/lib/pexx/service.server";

/**
 * GET  /api/pexx/sender-profile — the signed-in user's saved sender details (ID number masked).
 * POST /api/pexx/sender-profile — save some or all of them; stored encrypted, reused next time.
 */
export const Route = createFileRoute("/api/pexx/sender-profile")({
  server: {
    handlers: {
      GET: ({ request }) =>
        handleUserRequest(
          request,
          undefined,
          async (user) => {
            const deps = pexxDeps();
            requirePexxTestRoute(deps);
            return json(await getSenderProfileView(user.id, deps));
          },
          USER_LIMITS.pexxRead,
        ),
      POST: ({ request }) =>
        handleUserRequest(
          request,
          SenderProfileInput,
          async (user, body) => {
            const deps = pexxDeps();
            requirePexxTestRoute(deps);
            return json(await saveSenderProfile(user.id, body, deps));
          },
          USER_LIMITS.pexxAction,
        ),
    },
  },
});
