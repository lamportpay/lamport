# Persona → PEXX: sandbox test and build outline

Sandbox only. Nothing here touches Production, the live database, LIVE mode or Persona account settings.

## The flow (live design, no Persona API calls)

The Persona Startup Program excludes API-based integration, so the live flow uses only a hosted
link and a signed webhook:

1. In /pay, LamportPay sends the customer to Persona's generic hosted link for the
   "KYC + AML: GovID + Selfie" template, with the LamportPay user id as `reference-id` and a
   `redirect-uri` back to /pay.
2. The customer finishes ID + selfie on Persona's page and is sent back to /pay. The redirect's
   query string is only a hint; /pay shows "checking" until the webhook arrives.
3. Persona sends `inquiry.approved` to a LamportPay webhook route. The route checks
   `Persona-Signature` (HMAC-SHA256 over `t.rawBody`), answers 2xx within 5 s, and processes after.
4. The handler maps the payload to PEXX's sender fields, stores them encrypted with the user
   (no images), and marks which fields /pay still has to ask for.
5. On each PEXX payout, `fiat-payout/create` carries the sender object built from that profile.

PEXX needs no PEXX user, KYC submission or document for a payout: the sender is passed inline
on every `fiat-payout/create`. PEXX can later raise a Request for Information (`rfi.requested`
webhook) asking for files, for example an ID front image, which LamportPay does not hold.

### Webhook setting this needs

By default Persona's webhook sends the inquiry and its fields but no related objects. To get
the ID class, nationality, issuing country and expiry, the webhook's "included objects" setting
has to include the Government ID verification for `inquiry.approved` (an account change for
the owner or Ghazanfar to make).

## Which sender fields each ID gives

| PEXX sender field | Passport | UK driving licence | Pakistan CNIC |
| --- | --- | --- | --- |
| name, first and last name, date of birth | yes | yes | yes |
| idType / idSubType | 1 / PASSPORT | 4 (others) / DRIVER_LICENSE | 2 / ID_CARD |
| idValue, idIssueCountry, idExpireDate | yes | yes | yes |
| idIssueDate (AED) | yes | yes | yes |
| gender (CNY) | yes | not printed | yes |
| nationality | yes | no: ask in /pay | not printed: ask in /pay, or set Pakistani by rule if the owner agrees |
| address, city, postcode, country | no: ask | yes (country: ask or set from issuing country) | printed in Urdu; treat as missing and ask |
| email, phone | not on any ID: Persona form field or LamportPay account | same | same |
| phoneCountryCode | LamportPay supplies | same | same |

These are what the documents print. Persona's sandbox only simulates results, so the real
extraction per ID type is confirmed on the first live checks.

What /pay asks, by payout currency (run the probe for the exact list):

- **PKR, PHP, VND:** nothing beyond email and phone.
- **IDR:** nationality for a licence or CNIC.
- **INR, GBP, EUR, USD:** nationality (licence, CNIC) and address (passport, CNIC).
- **AED:** postcode for a passport or CNIC.
- **CNY:** gender for a licence; country of residence.

## Files on this branch

- `scripts/lib/persona-pexx.mjs`: webhook payload → PEXX sender mapping, per-currency required
  fields, ISO country codes, Persona signature check, PEXX request signing (for the payout adapter).
- `scripts/persona-pexx-sandbox-probe.mjs`: prints which sender fields are missing per currency.
- `tests/persona-pexx.unit.test.ts`: 18 offline tests.

## Sandbox test, step by step

Ghazanfar puts these in `.env.local` himself (never in chat, never committed):

```
PERSONA_API_KEY=persona_sandbox_...          # Sandbox environment key
PERSONA_WEBHOOK_SECRET=wbhsec_...            # Sandbox webhook secret
PERSONA_INQUIRY_TEMPLATE_ID=itmpl_...        # KYC + AML: GovID + Selfie
PERSONA_GOVID_VERIFICATION_TEMPLATE_ID=vtmpl_...
PERSONA_SELFIE_VERIFICATION_TEMPLATE_ID=vtmpl_...   # optional
```

1. `npx vitest run tests/persona-pexx.unit.test.ts`: mapping and signature logic, no keys needed.
2. `node --use-env-proxy scripts/persona-pexx-sandbox-probe.mjs`: API route, simulated pass.
   Expect "approved" and a missing-fields line per currency.
3. Hosted-link route (the live design): open the template's sandbox hosted link with a test
   `reference-id`, choose the passing simulation, and let it redirect. Save the `inquiry.approved`
   event body and its `Persona-Signature` header, then run
   `node scripts/persona-pexx-sandbox-probe.mjs --event-file event.json --signature "<header>"`.
   Expect "Webhook signature: valid" and the same missing fields as step 2.
4. Repeat step 3 with a failing simulation: no `inquiry.approved` event, so nothing is mapped.
5. With the webhook's included setting changed (account change, ask first), repeat step 3:
   the ID class and nationality now appear and fewer fields are missing.
6. After an address and nationality step is added to the Sandbox template (account change, ask
   first), repeat step 3: GBP, EUR, USD and INR should show nothing missing for a passport.

## Build outline (when the go-ahead comes)

- `/pay`: "Verify identity" button that opens the hosted link; a "checking" state on return.
- `api/webhooks/persona`: raw body, signature check, dedupe on event id, respond fast,
  process `inquiry.approved` / `inquiry.declined`; ignore out-of-order older events.
- Encrypted sender profile per user; never store images; record the Persona inquiry id.
- Short /pay form for the missing fields only, per payout currency.
- PEXX payout adapter uses the profile for `sender`; RFI handling raises an admin alert.
