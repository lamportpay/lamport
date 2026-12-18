import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { handleUserRequest, json } from "@/lib/payments/http.server";
import { USER_LIMITS } from "@/lib/payments/rate-limit.server";
import { pexxDeps } from "@/lib/pexx/deps.server";
import { getPexxRate, requirePexxTestRoute } from "@/lib/pexx/service.server";

const Input = z.object({ currency: z.string().regex(/^[A-Za-z]{3}$/) }).strict();

/** POST /api/pexx/rate — PEXX sandbox off-ramp rate, USD to the payout currency. */
export const Route = createFileRoute("/api/pexx/rate")({
  server: {
    handlers: {
      POST: ({ request }) =>
        handleUserRequest(
          request,
          Input,
          async (_user, body) => {
            const deps = pexxDeps();
            requirePexxTestRoute(deps);
            return json(await getPexxRate(body.currency, deps));
          },
          USER_LIMITS.pexxRead,
        ),
    },
  },
});
