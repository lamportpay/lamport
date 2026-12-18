import { createFileRoute } from "@tanstack/react-router";

import { AppLayout } from "@/components/app/AppLayout";
import { PexxTestPanel } from "@/components/app/PexxTestPanel";

/**
 * PEXX payouts in the PEXX sandbox (TEST MODE only; every API behind it refuses LIVE MODE).
 * Not linked from the navigation: open /pexx-test on a Preview deployment.
 */
export const Route = createFileRoute("/_authenticated/pexx-test")({
  head: () => ({
    meta: [
      { title: "PEXX sandbox | LamportPay" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: () => (
    <AppLayout>
      <PexxTestPanel />
    </AppLayout>
  ),
});
