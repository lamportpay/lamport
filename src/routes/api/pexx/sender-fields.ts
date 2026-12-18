import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { handleUserRequest, json } from "@/lib/payments/http.server";
import { USER_LIMITS } from "@/lib/payments/rate-limit.server";
import { pexxDeps } from "@/lib/pexx/deps.server";
import { requirePexxTestRoute, senderFieldsNeeded } from "@/lib/pexx/service.server";

const Input = z.object({ currency: z.string().regex(/^[A-Za-z]{3}$/) }).strict();

/** POST /api/pexx/sender-fields — which sender details a payout in `currency` still needs. */
export const Route = createFileRoute("/api/pexx/sender-fields")({
  server: {
    handlers: {
      POST: ({ request }) =>
        handleUserRequest(
          request,
          Input,
          async (user, body) => {
            const deps = pexxDeps();
            requirePexxTestRoute(deps);
            return json(await senderFieldsNeeded(user.id, body.currency, deps));
          },
          USER_LIMITS.pexxRead,
        ),
    },
  },
});
