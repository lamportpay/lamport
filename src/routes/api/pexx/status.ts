import { createFileRoute } from "@tanstack/react-router";

import { handleUserRequest, json } from "@/lib/payments/http.server";
import { USER_LIMITS } from "@/lib/payments/rate-limit.server";
import { PEXX_BENEFICIARY_FIELDS } from "@/lib/pexx/beneficiary";
import { pexxSetupReport } from "@/lib/pexx/config.server";
import { pexxDeps } from "@/lib/pexx/deps.server";
import { routingTable } from "@/lib/pexx/routing-table";

/**
 * GET /api/pexx/status — PEXX setup on this deployment (no secrets), the per-country
 * routing it produces, and the bank-detail fields per currency (the test page's form).
 */
export const Route = createFileRoute("/api/pexx/status")({
  server: {
    handlers: {
      GET: ({ request }) =>
        handleUserRequest(
          request,
          undefined,
          async () => {
            const deps = pexxDeps();
            return json({
              mode: deps.mode,
              setup: pexxSetupReport(),
              routing: routingTable({
                mode: deps.mode,
                pexxEnabled: deps.pexxEnabled,
                pexxCurrencies: deps.pexxCurrencies,
              }),
              beneficiaryFields: PEXX_BENEFICIARY_FIELDS,
            });
          },
          USER_LIMITS.pexxRead,
        ),
    },
  },
});
