/** The per-country routing table (admin view and the test page). Pure. */
import { COUNTRY_CURRENCY } from "@/lib/country-currency";

import { payoutProviderFor, type RoutingOptions } from "./routing";

export type RoutingRow = {
  country: string;
  currency: string;
  provider: "pexx" | "stables";
  reason: string;
};

export function routingTable(options: RoutingOptions): RoutingRow[] {
  return Object.entries(COUNTRY_CURRENCY)
    .map(([country, currency]) => {
      const d = payoutProviderFor({ country, currency }, options);
      return { country, currency, provider: d.provider, reason: d.reason };
    })
    .sort((a, b) =>
      a.provider === b.provider
        ? a.country.localeCompare(b.country)
        : a.provider === "pexx"
          ? -1
          : 1,
    );
}
