// SANDBOX ONLY. Shows which PEXX payout sender fields a Persona "GovID + Selfie" check supplies,
// per payout currency, and which ones /pay would still have to ask for.
//
// Two ways in:
//   A) --event-file <file.json> [--signature "<Persona-Signature header>"]
//      Maps a saved Persona webhook event body (inquiry.approved). This is the live design:
//      hosted link → webhook, no Persona API calls. With --signature it also checks the
//      signature against PERSONA_WEBHOOK_SECRET.
//   B) no --event-file: uses the Persona sandbox API (allowed on the trial, for testing only) to
//      create an inquiry, simulate a passed ID + selfie, approve it and read it back.
//
// Prints field NAMES and statuses only: never values, keys or secrets. Writes nothing anywhere.
// Persona sandbox results are simulated: no real person or document is checked.
//
// Usage: node --use-env-proxy scripts/persona-pexx-sandbox-probe.mjs [--event-file f.json [--signature "t=..,v1=.."]]
// .env.local (sandbox values, see docs/integrations/persona-pexx-sandbox.md):
//   PERSONA_API_KEY (persona_sandbox_...), PERSONA_WEBHOOK_SECRET (for --signature),
//   PERSONA_INQUIRY_TEMPLATE_ID (itmpl_...), PERSONA_GOVID_VERIFICATION_TEMPLATE_ID (vtmpl_...),
//   PERSONA_SELFIE_VERIFICATION_TEMPLATE_ID (optional)
import { existsSync, readFileSync } from "node:fs";
import {
  PEXX_SENDER_REQUIRED,
  inquiryFromWebhookEvent,
  personaToPexxSender,
  verifyPersonaSignature,
} from "./lib/persona-pexx.mjs";

const envFile = ["../.env.local", "../.env"]
  .map((p) => new URL(p, import.meta.url))
  .find((u) => existsSync(u));
const env = envFile
  ? Object.fromEntries(
      readFileSync(envFile, "utf8")
        .split(/\r?\n/)
        .filter((l) => /^[A-Z0-9_]+=/.test(l))
        .map((l) => [
          l.slice(0, l.indexOf("=")),
          l.slice(l.indexOf("=") + 1).replace(/^"|"$/g, ""),
        ]),
    )
  : {};
const args = process.argv.slice(2);
const arg = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);

let doc;
const eventFile = arg("--event-file");
if (eventFile) {
  const raw = readFileSync(eventFile, "utf8");
  const sig = arg("--signature");
  if (sig) {
    if (!env.PERSONA_WEBHOOK_SECRET)
      throw new Error("Missing PERSONA_WEBHOOK_SECRET for --signature");
    // A saved event is old, so the time window is skipped here; the real handler keeps it.
    const ok = verifyPersonaSignature(sig, raw, env.PERSONA_WEBHOOK_SECRET, Infinity);
    console.log(`Webhook signature: ${ok ? "valid" : "INVALID"}`);
  }
  const event = JSON.parse(raw);
  console.log(`Event: ${event?.data?.attributes?.name ?? "unknown"}`);
  doc = inquiryFromWebhookEvent(event);
} else {
  if (!env.PERSONA_API_KEY?.startsWith("persona_sandbox_"))
    throw new Error("Refusing: PERSONA_API_KEY is not a sandbox (persona_sandbox_) key.");
  for (const k of ["PERSONA_INQUIRY_TEMPLATE_ID", "PERSONA_GOVID_VERIFICATION_TEMPLATE_ID"])
    if (!env[k]) throw new Error(`Missing ${k}`);
  const api = async (method, path, body) => {
    const res = await fetch(`https://api.withpersona.com/api/v1${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${env.PERSONA_API_KEY}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok)
      throw new Error(
        `Persona ${method} ${path.split("?")[0]} → HTTP ${res.status} ${json?.errors?.[0]?.title ?? ""}`,
      );
    return json;
  };
  const created = await api("POST", "/inquiries", {
    data: { attributes: { "inquiry-template-id": env.PERSONA_INQUIRY_TEMPLATE_ID } },
    meta: { "auto-create-account-reference-id": `probe-${Date.now()}` },
  });
  const id = created.data.id;
  console.log(`Persona sandbox inquiry created: ${id}`);
  const actions = [
    { type: "start_inquiry" },
    {
      type: "create_passed_verification",
      data: { "verification-template-id": env.PERSONA_GOVID_VERIFICATION_TEMPLATE_ID },
    },
  ];
  if (env.PERSONA_SELFIE_VERIFICATION_TEMPLATE_ID)
    actions.push({
      type: "create_passed_verification",
      data: { "verification-template-id": env.PERSONA_SELFIE_VERIFICATION_TEMPLATE_ID },
    });
  actions.push({ type: "complete_inquiry" }, { type: "approve_inquiry" });
  await api("POST", `/inquiries/${id}/perform-simulate-actions`, {
    meta: { "simulate-actions": actions },
  });
  for (let i = 0; i < 10; i++) {
    doc = await api("GET", `/inquiries/${id}?include=verifications`);
    if (doc.data.attributes.status === "approved") break;
    await new Promise((r) => setTimeout(r, 1500));
  }
}

console.log(`Inquiry status: ${doc?.data?.attributes?.status ?? "unknown"}`);
console.log(
  "Included verifications:",
  (doc?.included ?? [])
    .filter((r) => r.type?.startsWith("verification/"))
    .map((r) => `${r.type}=${r.attributes?.status} (class ${r.attributes?.["id-class"] ?? "-"})`)
    .join(", ") || "none",
);
const notes = new Set();
for (const cur of Object.keys(PEXX_SENDER_REQUIRED)) {
  // phoneCountryCode is always LamportPay's to supply; mark it present so the gaps are Persona's.
  const r = personaToPexxSender(doc, cur, { phoneCountryCode: "+00" });
  r.notes.forEach((n) => notes.add(n));
  console.log(`${cur.padEnd(4)} missing: ${r.missing.join(", ") || "nothing"}`);
}
for (const n of notes) console.log("Note:", n);
