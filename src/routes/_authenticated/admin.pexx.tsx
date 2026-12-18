import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { RefreshCw } from "lucide-react";
import { useState } from "react";

import {
  AdminPage,
  EmptyState,
  ErrorState,
  LoadingState,
  Panel,
} from "@/components/admin/AdminShell";
import { Button } from "@/components/ui/button";
import { getPexxAdminOverview, getPexxPayoutEvents } from "@/lib/admin-pexx.functions";

export const Route = createFileRoute("/_authenticated/admin/pexx")({
  head: () => ({ meta: [{ title: "PEXX payouts | LamportPay Admin" }] }),
  component: PexxAdminPage,
});

const STATE_STYLE: Record<string, string> = {
  paid: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  processing: "bg-sky-500/10 text-sky-700 dark:text-sky-300",
  creating: "bg-sky-500/10 text-sky-700 dark:text-sky-300",
  unknown: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
  cancelled: "bg-destructive/10 text-destructive",
  reversed: "bg-destructive/10 text-destructive",
  create_failed: "bg-destructive/10 text-destructive",
};

function StateChip({ state }: { state: string }) {
  return (
    <span
      className={`rounded-md px-2 py-0.5 text-xs font-semibold ${STATE_STYLE[state] ?? "bg-muted"}`}
    >
      {state.replace("_", " ")}
    </span>
  );
}

function History({ id }: { id: string }) {
  const fetchEvents = useServerFn(getPexxPayoutEvents);
  const query = useQuery({
    queryKey: ["admin", "pexx", "events", id],
    queryFn: () => fetchEvents({ data: { id } }),
  });
  if (query.isLoading) return <p className="text-xs text-muted-foreground">Loading history…</p>;
  if (query.error) return <ErrorState error={query.error} />;
  return (
    <ul className="space-y-1 text-xs text-muted-foreground">
      {(query.data ?? []).map((e) => (
        <li key={e.id}>
          {new Date(e.created_at).toLocaleString()} · {e.kind} · {JSON.stringify(e.detail)}
        </li>
      ))}
    </ul>
  );
}

function PexxAdminPage() {
  const fetchOverview = useServerFn(getPexxAdminOverview);
  const query = useQuery({ queryKey: ["admin", "pexx"], queryFn: () => fetchOverview() });
  const [open, setOpen] = useState<string | null>(null);
  const data = query.data;

  return (
    <AdminPage
      title="PEXX payouts"
      description="PEXX sandbox payouts (TEST MODE). Countries PEXX pays out go to PEXX; the rest stay on Stables. Funding is simulated until the owner decides how customer funds reach PEXX."
      actions={
        <Button
          variant="outline"
          size="sm"
          onClick={() => query.refetch()}
          disabled={query.isFetching}
        >
          <RefreshCw />
          Refresh
        </Button>
      }
    >
      {query.isLoading ? (
        <LoadingState />
      ) : query.error ? (
        <ErrorState error={query.error} />
      ) : data ? (
        <div className="space-y-4">
          <Panel title="Setup on this deployment">
            <ul className="space-y-1 p-4 text-sm">
              <li>Mode: {data.mode === "test" ? "TEST" : "LIVE (PEXX stays off)"}</li>
              <li>PEXX switched on: {data.setup.enabled ? "yes" : "no"}</li>
              <li>
                PEXX keys:{" "}
                {data.setup.configured
                  ? `set (${data.setup.environment})`
                  : `not ready: ${data.setup.reason}`}
              </li>
              <li>Webhook secret: {data.setup.webhookSecretSet ? "set" : "not set"}</li>
              <li>Sender details key: {data.setup.senderProfileKeySet ? "set" : "not set"}</li>
              <li>
                Database tables:{" "}
                {data.tablesReady ? "ready" : "not yet created (PEXX migration not applied)"}
              </li>
            </ul>
          </Panel>

          <Panel
            title="Routing by country"
            description="Which partner pays each country with the settings above."
          >
            <div className="grid gap-1 p-4 text-sm sm:grid-cols-2">
              <div>
                <div className="mb-1 font-medium">PEXX</div>
                <p className="text-muted-foreground">
                  {data.routing
                    .filter((r) => r.provider === "pexx")
                    .map((r) => `${r.country} (${r.currency})`)
                    .join(", ") || "None"}
                </p>
              </div>
              <div>
                <div className="mb-1 font-medium">Stables</div>
                <p className="text-muted-foreground">
                  {data.routing.filter((r) => r.provider === "stables").length} countries
                </p>
              </div>
            </div>
          </Panel>

          <Panel title="Recent sandbox payouts">
            {data.payouts.length === 0 ? (
              <EmptyState>No PEXX payouts yet.</EmptyState>
            ) : (
              <ul className="divide-y divide-border/60">
                {data.payouts.map((p) => (
                  <li key={p.id} className="space-y-2 p-4 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <StateChip state={p.state} />
                      <span className="font-medium">
                        {p.payout_amount} {p.payout_currency} to {p.beneficiary_name}
                        {p.beneficiary_last4 ? ` (…${p.beneficiary_last4})` : ""}
                      </span>
                      <span className="text-xs text-muted-foreground">{p.country}</span>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {p.merchant_reference_id} · {new Date(p.created_at).toLocaleString()} · PEXX
                      status {p.pexx_status ?? "none"}
                      {p.deduction_amount
                        ? ` · debited ${p.deduction_amount} ${p.deduction_currency}`
                        : ""}
                      {p.total_fee ? ` · fee ${p.total_fee} ${p.fee_currency ?? ""}` : ""} · funding{" "}
                      {p.funding_status}
                    </div>
                    {p.error_message && (
                      <div className="text-xs text-destructive">
                        {p.error_code ? `${p.error_code}: ` : ""}
                        {p.error_message}
                      </div>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setOpen(open === p.id ? null : p.id)}
                    >
                      {open === p.id ? "Hide history" : "Show history"}
                    </Button>
                    {open === p.id && <History id={p.id} />}
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Recent PEXX webhooks">
            {data.webhooks.length === 0 ? (
              <EmptyState>No webhooks received yet.</EmptyState>
            ) : (
              <ul className="divide-y divide-border/60 text-sm">
                {data.webhooks.map((w) => (
                  <li key={w.event_id} className="p-3">
                    {w.event_type} · {w.status} · {w.merchant_reference_id ?? "no reference"} ·{" "}
                    {new Date(w.received_at).toLocaleString()}
                    {w.last_error && (
                      <span className="block text-xs text-destructive">{w.last_error}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      ) : null}
    </AdminPage>
  );
}
