# PEXX payouts (TEST MODE, sandbox)

Built 17 December 2026 on `feat/pexx-payouts-test`. Read with `CLAUDE.md` (its rules win).

## What it is

PEXX pays out to bank accounts from a prefunded balance. LamportPay sends each payout with the
sender's details inline (PEXX keeps no customer accounts). This change adds:

| Part                                                                                       | Where                                                                                                     |
| ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| Request signing (RSA token calls, HMAC-SHA512 business calls), webhook check (HMAC-SHA256) | `src/lib/pexx/signing.ts`                                                                                 |
| API client: token cache and refresh, create payout, query payouts, rates                   | `src/lib/pexx/client.server.ts`                                                                           |
| Configuration, sandbox lock, LIVE lock (`PEXX_LIVE_UNLOCKED = false`)                      | `src/lib/pexx/config.server.ts`                                                                           |
| Sender details PEXX needs per currency, and the form's field list                          | `src/lib/pexx/sender.ts`                                                                                  |
| Bank details per currency (PKR, PHP, IDR, INR, VND, GBP, EUR, USD)                         | `src/lib/pexx/beneficiary.ts`                                                                             |
| Saved sender details, AES-256-GCM, bound to the user                                       | `src/lib/pexx/profile-crypto.server.ts`                                                                   |
| Routing: PEXX for the currencies it pays out, Stables for the rest                         | `src/lib/pexx/routing.ts`                                                                                 |
| Payout flow, status sync, webhook handling, reconcile                                      | `src/lib/pexx/service.server.ts`                                                                          |
| Funding stub (owner decision pending)                                                      | `src/lib/pexx/funding.server.ts`                                                                          |
| API routes                                                                                 | `src/routes/api/pexx/*`, `src/routes/api/public/pexx-webhook.ts`, `src/routes/api/cron/reconcile-pexx.ts` |
| Test page (not in the menu)                                                                | `/pexx-test`                                                                                              |
| Admin view                                                                                 | Admin → PEXX (sandbox), `/admin/pexx`                                                                     |
| Database tables                                                                            | `supabase/migrations/20261217100000_pexx_payouts.sql` (**not applied**)                                   |
| Tests                                                                                      | `tests/pexx-*.unit.test.ts`                                                                               |

## Safety lines

- PEXX runs in **TEST MODE only**. In LIVE MODE every PEXX route answers 403 and routing keeps
  every country on Stables. Opening it needs the funding decision and a reviewed code change.
- Only the sandbox host `qa.saas.pexx.com` is accepted; the production host is refused.
- PEXX is **off by default** (`PEXX_ENABLED`). With it off nothing changes for anyone.
- `/pay` is **not switched to PEXX** yet: the live payment flow is untouched. The test page
  runs the PEXX flow on its own.
- Saved sender details are encrypted by the server; the database holds ciphertext only.
  Beneficiaries are kept as name and last 4 characters.
- Keys stay on the server (checked by `scripts/check-client-bundle.mjs`).

## Funding (owner decision, not designed here)

PEXX takes each payout from a prefunded balance the moment it is created. How a customer's USDC
reaches that balance is still to be decided by the owner. Until then:

- TEST MODE: funding is **simulated**; payouts use the sandbox balance and are recorded with
  `funding_status = simulated`.
- LIVE MODE: refused (`pexx_funding_not_designed`).

`src/lib/pexx/funding.server.ts` is the one place to replace once the decision is made.

## Setup on a Preview deployment (Ghazanfar)

All values go in Vercel → Settings → Environment Variables with **Preview only** ticked (scoped
to the `vercel-preview-migration` branch is safest). Nothing on Production changes. Keys are never
shared in chat or committed.

**Where the test link comes from.** `vercel.json` turns Git deployments off for every branch
except `vercel-preview-migration`, so this feature branch gets no Vercel build of its own. The
test link is the `vercel-preview-migration` preview once this PR is merged into it; PEXX stays
off there until `PEXX_ENABLED=1` is set. To test before merging instead, either add this branch
to `git.deploymentEnabled` in `vercel.json` on the PR, or run a manual preview deploy of the
branch with the Vercel CLI. Neither touches `main` or Production.

1. **Database (needs owner approval first).** TEST and LIVE share the Supabase project
   `gdksfksypkcfiohozzsx`, so the migration was not applied. After approval, apply
   `supabase/migrations/20261217100000_pexx_payouts.sql` to that project. It only adds four new
   tables (service-role writes, admin reads) and changes nothing existing.
2. **RSA key pair (on Ghazanfar's own machine; the private key never leaves it).** These are the
   commands from PEXX's auth docs. Only `merchant_public_key.pem` goes to PEXX:
   ```
   openssl genrsa -out merchant_private_key.pem 2048
   openssl pkcs8 -topk8 -inform PEM -outform PEM -in merchant_private_key.pem -out merchant_private_key_pkcs8.pem -nocrypt
   openssl rsa -in merchant_private_key.pem -pubout -out merchant_public_key.pem
   grep -v '^-----' merchant_private_key_pkcs8.pem | tr -d '\r\n' > merchant_private_key.txt
   ```
   The one line in `merchant_private_key.txt` (starts `MIIE`) is the value for `PEXX_PRIVATE_KEY`.
3. **Environment variables (Preview):**
   | Name                            | Value                                                                           |
   | ------------------------------- | ------------------------------------------------------------------------------- |
   | `PEXX_ENABLED`                  | `1`                                                                             |
   | `PEXX_API_URL`                  | leave empty (defaults to `https://qa.saas.pexx.com`)                            |
   | `PEXX_API_KEY`                  | sandbox API key from the PEXX dashboard                                         |
   | `PEXX_MERCHANT_CODE`            | sandbox merchant code                                                           |
   | `PEXX_PRIVATE_KEY`              | from step 2                                                                     |
   | `PEXX_WEBHOOK_SECRET`           | the `whsec_…` secret PEXX shows for the webhook in step 4                       |
   | `SENDER_PROFILE_ENCRYPTION_KEY` | `openssl rand -base64 32` (new value; losing it makes saved details unreadable) |
   | `PEXX_PAYOUT_CURRENCIES`        | optional, e.g. `PKR,INR`; default is all eight                                  |
   | `PEXX_DEDUCTION_CURRENCY`       | optional, `USDC` by default                                                     |
4. **Webhook in the PEXX sandbox dashboard:** URL
   `https://lamport-git-vercel-preview-migration-lamportpay-7634.vercel.app/api/public/pexx-webhook`
   (the stable branch address of the test deployment), event `payout.updated`. A Preview behind
   Vercel login answers 401 to PEXX; use a Protection Bypass or rely on the status check and the
   reconcile route below (the page's "Check status" reads PEXX directly).
5. **Redeploy the Preview**, sign in, open `/pexx-test`:
   "Check connection" → choose a country → "Get PEXX rate" → fill your details once → bank
   details → "Send sandbox payout" → "Check status". Admin → PEXX (sandbox) shows every payout,
   its history and webhooks.

Optional: `GET /api/cron/reconcile-pexx` with `Authorization: Bearer $CRON_SECRET` re-reads open
payouts. It is not scheduled in `vercel.json` (that file drives Production cron).

## Status rule

PEXX's query API is the source of truth. A webhook only triggers a fresh query; a payout becomes
`paid`, `cancelled` or `reversed` only when the query says so. States move forward only, except
`paid` → `reversed`. A create that got no answer is `unknown` until the query settles it; one
PEXX has no record of becomes `create_failed`. `merchantReferenceId` is `LP-<payout id>`, so a
retry never pays twice.

## Open points to check in the sandbox

- USD: PEXX lists the US personal fields "when payoutMethod = BANK_TRANSFER" but not where that
  field goes; it is sent inside `beneficiaryMethod`.
- Bank codes: the forms take PEXX's bank code as typed; a picker from PEXX's bank list can follow.
- CNY is left out (native-script names and file binding), as in the Stables flow.
- Requests for information (RFI) and uploaded files are not handled yet.
- Wiring `/pay` to PEXX waits on the funding decision. When it comes, `/pay` calls
  `payoutProviderFor`, asks `senderFieldsNeeded` once, and reuses the saved details; the fee,
  limits and country list stay as they are.
- Persona: the sender details here use PEXX's field names, so the Persona mapping
  (`scripts/lib/persona-pexx.mjs` in the Persona sandbox pull request) can fill them directly.
