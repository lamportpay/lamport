/**
 * PEXX sandbox test page (TEST MODE only). Exercises the whole PEXX flow end to end on a
 * Preview deployment: setup check, rate, the sender-details form (asks only the fields the
 * currency needs, saved encrypted and reused), bank details, a sandbox payout and its status.
 *
 * Funding is simulated: how customer USDC reaches the PEXX balance is the owner's open
 * decision, so /pay itself is not switched to PEXX yet (docs/integrations/pexx-payouts.md).
 */
import { Loader2, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PaymentApiError, paymentApi } from "@/lib/payments/api-client";
import type { BeneficiaryField } from "@/lib/pexx/beneficiary";
import { SENDER_FIELD_UI, type SenderField } from "@/lib/pexx/sender";

type Status = {
  mode: "test" | "live";
  setup: {
    enabled: boolean;
    configured: boolean;
    reason: string | null;
    environment: string | null;
    webhookSecretSet: boolean;
    senderProfileKeySet: boolean;
    payoutCurrencies: string[];
  };
  routing: { country: string; currency: string; provider: "pexx" | "stables"; reason: string }[];
  beneficiaryFields: Record<string, BeneficiaryField[]>;
};

type ProfileView = {
  profile: Partial<Record<SenderField, string>>;
  idValueLast4: string | null;
  fieldsPresent: string[];
  updatedAt: string | null;
};

type Payout = {
  id: string;
  state: string;
  reference: string;
  country: string;
  payoutCurrency: string;
  payoutAmount: string;
  deductionCurrency: string;
  deductionAmount: string | null;
  rate: string | null;
  totalFee: string | null;
  feeCurrency: string | null;
  pexxStatus: string | null;
  beneficiaryName: string;
  beneficiaryLast4: string | null;
  error: string | null;
  createdAt: string;
};

const errorText = (e: unknown) => {
  if (e instanceof PaymentApiError) {
    const fields = e.fields.map((f) => `${f.field ?? "details"}: ${f.message}`).join("; ");
    return fields ? `${e.message} ${fields}` : e.message;
  }
  return e instanceof Error ? e.message : "Something went wrong.";
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-lg border border-border p-4">
      <h2 className="text-sm font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1 text-sm">
      <span className="font-medium">{label}</span>
      {children}
      {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}

const selectClass =
  "h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus:outline-none focus:ring-1 focus:ring-ring";

export function PexxTestPanel() {
  const [status, setStatus] = useState<Status | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [check, setCheck] = useState<string | null>(null);
  const [country, setCountry] = useState("");
  const [amount, setAmount] = useState("1000");
  const [rate, setRate] = useState<string | null>(null);
  const [profile, setProfile] = useState<ProfileView | null>(null);
  const [missing, setMissing] = useState<SenderField[]>([]);
  const [sender, setSender] = useState<Partial<Record<SenderField, string>>>({});
  const [bank, setBank] = useState<Record<string, string>>({});
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const pexxCountries = useMemo(
    () => status?.routing.filter((r) => r.provider === "pexx") ?? [],
    [status],
  );
  const currency = pexxCountries.find((r) => r.country === country)?.currency ?? "";
  const bankFields = (currency && status?.beneficiaryFields[currency]) || [];

  const loadStatus = useCallback(async () => {
    try {
      const { data } = await paymentApi<Status>("/api/pexx/status");
      setStatus(data);
      setStatusError(null);
    } catch (e) {
      setStatusError(errorText(e));
    }
  }, []);

  const loadPayouts = useCallback(async () => {
    try {
      const { data } = await paymentApi<{ payouts: Payout[] }>("/api/pexx/payouts");
      setPayouts(data.payouts);
    } catch {
      /* shown by the status section */
    }
  }, []);

  const loadProfile = useCallback(async () => {
    try {
      const { data } = await paymentApi<ProfileView>("/api/pexx/sender-profile");
      setProfile(data);
    } catch {
      setProfile(null);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const ready = Boolean(status?.setup.enabled && status.mode === "test");
  useEffect(() => {
    if (!ready) return;
    void loadPayouts();
    void loadProfile();
  }, [ready, loadPayouts, loadProfile]);

  useEffect(() => {
    if (!ready || !currency) return;
    setRate(null);
    setBank({});
    paymentApi<{ missing: SenderField[] }>("/api/pexx/sender-fields", {
      method: "POST",
      body: { currency },
    })
      .then(({ data }) => setMissing(data.missing))
      .catch((e) => setMessage(errorText(e)));
  }, [ready, currency, profile?.updatedAt]);

  async function run(label: string, task: () => Promise<void>) {
    setBusy(label);
    setMessage(null);
    try {
      await task();
    } catch (e) {
      setMessage(errorText(e));
    } finally {
      setBusy(null);
    }
  }

  if (statusError) return <p className="p-6 text-sm text-destructive">{statusError}</p>;
  if (!status) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }
  if (status.mode !== "test") {
    return (
      <p className="mx-auto max-w-xl px-4 py-16 text-center text-sm text-muted-foreground">
        PEXX testing is only available on test deployments.
      </p>
    );
  }

  const s = status.setup;
  return (
    <div className="mx-auto max-w-3xl space-y-4 px-4 py-8">
      <div>
        <h1 className="text-xl font-semibold">PEXX payouts (sandbox)</h1>
        <p className="text-sm text-muted-foreground">
          Test page only. Payouts go to the PEXX sandbox and no money moves. Funding is simulated
          until the owner decides how customer funds reach PEXX.
        </p>
      </div>

      <Section title="1. Setup on this deployment">
        <ul className="space-y-1 text-sm">
          <li>PEXX switched on: {s.enabled ? "yes" : "no (PEXX_ENABLED)"}</li>
          <li>PEXX keys: {s.configured ? `set (${s.environment})` : `not ready: ${s.reason}`}</li>
          <li>Webhook secret: {s.webhookSecretSet ? "set" : "not set"}</li>
          <li>Sender details key: {s.senderProfileKeySet ? "set" : "not set"}</li>
          <li>Currencies through PEXX: {s.payoutCurrencies.join(", ") || "none"}</li>
        </ul>
        <Button
          size="sm"
          variant="outline"
          disabled={!s.configured || busy !== null}
          onClick={() =>
            run("check", async () => {
              const { data } = await paymentApi<{ ok: boolean; error?: string }>(
                "/api/pexx/check",
                {
                  method: "POST",
                },
              );
              setCheck(
                data.ok
                  ? "Connected: PEXX accepted the keys and signature."
                  : `Failed: ${data.error}`,
              );
            })
          }
        >
          {busy === "check" && <Loader2 className="mr-1 h-3 w-3 animate-spin" />}Check connection
        </Button>
        {check && <p className="text-sm">{check}</p>}
      </Section>

      {s.enabled && (
        <>
          <Section title="2. Where the money goes">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Country">
                <select
                  className={selectClass}
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                >
                  <option value="">Choose a country</option>
                  {pexxCountries.map((r) => (
                    <option key={r.country} value={r.country}>
                      {r.country} ({r.currency})
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={`Amount they receive${currency ? ` (${currency})` : ""}`}>
                <Input
                  value={amount}
                  onChange={(e) => setAmount(e.target.value.trim())}
                  inputMode="decimal"
                />
              </Field>
            </div>
            {currency && (
              <div className="flex items-center gap-2 text-sm">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!s.configured || busy !== null}
                  onClick={() =>
                    run("rate", async () => {
                      const { data } = await paymentApi<{
                        rate: string;
                        source: string;
                        target: string;
                      }>("/api/pexx/rate", { method: "POST", body: { currency } });
                      setRate(`1 ${data.source} = ${data.rate} ${data.target}`);
                    })
                  }
                >
                  Get PEXX rate
                </Button>
                {rate && <span>{rate}</span>}
              </div>
            )}
            <p className="text-xs text-muted-foreground">
              Countries not listed here stay on Stables (
              {status.routing.filter((r) => r.provider === "stables").length} countries).
            </p>
          </Section>

          {currency && (
            <Section title="3. Your details (asked once, saved encrypted)">
              {profile?.fieldsPresent.length ? (
                <p className="text-xs text-muted-foreground">
                  Saved:{" "}
                  {profile.fieldsPresent
                    .map((f) => SENDER_FIELD_UI[f as SenderField]?.label ?? f)
                    .join(", ")}
                  {profile.idValueLast4 ? ` (ID ending ${profile.idValueLast4})` : ""}
                </p>
              ) : null}
              {missing.length === 0 ? (
                <p className="text-sm">Nothing more is needed for {currency} payouts.</p>
              ) : (
                <>
                  <p className="text-sm">PEXX needs these for {currency} payouts:</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {missing.map((f) => {
                      const ui = SENDER_FIELD_UI[f];
                      return (
                        <Field key={f} label={ui.label} hint={ui.hint}>
                          {ui.kind === "select" ? (
                            <select
                              className={selectClass}
                              value={sender[f] ?? ""}
                              onChange={(e) => setSender({ ...sender, [f]: e.target.value })}
                            >
                              <option value="">Choose</option>
                              {ui.options?.map((o) => (
                                <option key={o.value} value={o.value}>
                                  {o.label}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <Input
                              type={ui.kind}
                              value={sender[f] ?? ""}
                              onChange={(e) => setSender({ ...sender, [f]: e.target.value })}
                            />
                          )}
                        </Field>
                      );
                    })}
                  </div>
                  <Button
                    size="sm"
                    disabled={busy !== null}
                    onClick={() =>
                      run("save", async () => {
                        const body = Object.fromEntries(
                          Object.entries(sender).filter(([, v]) => v && v.trim() !== ""),
                        );
                        const { data } = await paymentApi<ProfileView>("/api/pexx/sender-profile", {
                          method: "POST",
                          body,
                        });
                        setProfile(data);
                        setSender({});
                      })
                    }
                  >
                    {busy === "save" && <Loader2 className="mr-1 h-3 w-3 animate-spin" />}Save my
                    details
                  </Button>
                </>
              )}
            </Section>
          )}

          {currency && (
            <Section title="4. Bank details of the person being paid">
              <div className="grid gap-3 sm:grid-cols-2">
                {bankFields.map((f) => (
                  <Field
                    key={f.key}
                    label={`${f.label}${f.optional ? " (optional)" : ""}`}
                    hint={f.hint}
                  >
                    {f.options ? (
                      <select
                        className={selectClass}
                        value={bank[f.key] ?? ""}
                        onChange={(e) => setBank({ ...bank, [f.key]: e.target.value })}
                      >
                        <option value="">Choose</option>
                        {f.options.map((o) => (
                          <option key={o.value} value={o.value}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <Input
                        value={bank[f.key] ?? ""}
                        onChange={(e) => setBank({ ...bank, [f.key]: e.target.value })}
                      />
                    )}
                  </Field>
                ))}
              </div>
              <Button
                disabled={!s.configured || missing.length > 0 || busy !== null}
                onClick={() =>
                  run("send", async () => {
                    const beneficiary = Object.fromEntries(
                      Object.entries(bank).filter(([, v]) => v.trim() !== ""),
                    );
                    await paymentApi<Payout>("/api/pexx/payouts", {
                      method: "POST",
                      body: {
                        country,
                        payoutCurrency: currency,
                        payoutAmount: amount,
                        beneficiary,
                      },
                    });
                    setMessage("Sandbox payout sent to PEXX.");
                    await loadPayouts();
                  })
                }
              >
                {busy === "send" && <Loader2 className="mr-1 h-3 w-3 animate-spin" />}Send sandbox
                payout
              </Button>
            </Section>
          )}

          <Section title="5. Sandbox payouts">
            <Button
              size="sm"
              variant="outline"
              disabled={busy !== null}
              onClick={() => run("list", loadPayouts)}
            >
              <RefreshCw className="mr-1 h-3 w-3" />
              Refresh
            </Button>
            {payouts.length === 0 ? (
              <p className="text-sm text-muted-foreground">No sandbox payouts yet.</p>
            ) : (
              <ul className="divide-y divide-border text-sm">
                {payouts.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span>
                      {p.payoutAmount} {p.payoutCurrency} to {p.beneficiaryName}
                      {p.beneficiaryLast4 ? ` (…${p.beneficiaryLast4})` : ""}
                      <span className="block text-xs text-muted-foreground">
                        {p.reference} · {new Date(p.createdAt).toLocaleString()}
                        {p.deductionAmount
                          ? ` · debited ${p.deductionAmount} ${p.deductionCurrency}`
                          : ""}
                        {p.error ? ` · ${p.error}` : ""}
                      </span>
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="rounded bg-muted px-2 py-0.5 text-xs">{p.state}</span>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy !== null}
                        onClick={() =>
                          run(`sync-${p.id}`, async () => {
                            const { data } = await paymentApi<Payout>(`/api/pexx/payouts/${p.id}`);
                            setPayouts((list) => list.map((x) => (x.id === data.id ? data : x)));
                          })
                        }
                      >
                        Check status
                      </Button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </>
      )}

      {message && <p className="text-sm">{message}</p>}
    </div>
  );
}
