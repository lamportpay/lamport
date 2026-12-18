import { createFileRoute } from "@tanstack/react-router";

import { handleUserRequest, json } from "@/lib/payments/http.server";
import { USER_LIMITS } from "@/lib/payments/rate-limit.server";
import { pexxDeps } from "@/lib/pexx/deps.server";
import { checkPexxConnection, requirePexxTestRoute } from "@/lib/pexx/service.server";

/** POST /api/pexx/check — get a PEXX sandbox token: proves the keys and signatures work. */
export const Route = createFileRoute("/api/pexx/check")({
  server: {
    handlers: {
      POST: ({ request }) =>
        handleUserRequest(
          request,
          undefined,
          async () => {
            const deps = pexxDeps();
            requirePexxTestRoute(deps);
            return json(await checkPexxConnection(deps));
          },
          USER_LIMITS.pexxAction,
        ),
    },
  },
});
