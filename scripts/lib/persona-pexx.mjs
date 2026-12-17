// Persona → PEXX: pure helpers for the Persona sandbox probe and, later, the real webhook
// handler and PEXX payout adapter. No network, no environment, no logging.
//
// PEXX takes the sender inline on every payout (POST /apis/v1/fiat-payout/create, "sender"):
// name, email, phone and phoneCountryCode always, plus extra fields per payout currency.
// Persona supplies them from an approved inquiry: its fields, plus the Government ID
// verification when the webhook is set to include related objects (or the API read includes it).
//
// Sources: Persona OpenAPI 2026-09-29 (inquiry, verification-government-id, webhook
// included-allowlist); PEXX docs read 17 Dec 2026 (auth, fiat-payout/create sender object).
import { createHash, createHmac, createPrivateKey, createSign, timingSafeEqual } from "node:crypto";

// ISO 3166-1 alpha-2 → alpha-3 (Debian iso-codes). PEXX wants alpha-3; Persona gives alpha-2.
const ISO_PAIRS =
  "ADAND AEARE AFAFG AGATG AIAIA ALALB AMARM AOAGO AQATA ARARG ASASM ATAUT AUAUS AWABW AXALA AZAZE BABIH BBBRB BDBGD BEBEL BFBFA BGBGR BHBHR BIBDI BJBEN BLBLM BMBMU BNBRN BOBOL BQBES BRBRA BSBHS BTBTN BVBVT BWBWA BYBLR BZBLZ CACAN CCCCK CDCOD CFCAF CGCOG CHCHE CICIV CKCOK CLCHL CMCMR CNCHN COCOL CRCRI CUCUB CVCPV CWCUW CXCXR CYCYP CZCZE DEDEU DJDJI DKDNK DMDMA DODOM DZDZA ECECU EEEST EGEGY EHESH ERERI ESESP ETETH FIFIN FJFJI FKFLK FMFSM FOFRO FRFRA GAGAB GBGBR GDGRD GEGEO GFGUF GGGGY GHGHA GIGIB GLGRL GMGMB GNGIN GPGLP GQGNQ GRGRC GSSGS GTGTM GUGUM GWGNB GYGUY HKHKG HMHMD HNHND HRHRV HTHTI HUHUN IDIDN IEIRL ILISR IMIMN ININD IOIOT IQIRQ IRIRN ISISL ITITA JEJEY JMJAM JOJOR JPJPN KEKEN KGKGZ KHKHM KIKIR KMCOM KNKNA KPPRK KRKOR KWKWT KYCYM KZKAZ LALAO LBLBN LCLCA LILIE LKLKA LRLBR LSLSO LTLTU LULUX LVLVA LYLBY MAMAR MCMCO MDMDA MEMNE MFMAF MGMDG MHMHL MKMKD MLMLI MMMMR MNMNG MOMAC MPMNP MQMTQ MRMRT MSMSR MTMLT MUMUS MVMDV MWMWI MXMEX MYMYS MZMOZ NANAM NCNCL NENER NFNFK NGNGA NINIC NLNLD NONOR NPNPL NRNRU NUNIU NZNZL OMOMN PAPAN PEPER PFPYF PGPNG PHPHL PKPAK PLPOL PMSPM PNPCN PRPRI PSPSE PTPRT PWPLW PYPRY QAQAT REREU ROROU RSSRB RURUS RWRWA SASAU SBSLB SCSYC SDSDN SESWE SGSGP SHSHN SISVN SJSJM SKSVK SLSLE SMSMR SNSEN SOSOM SRSUR SSSSD STSTP SVSLV SXSXM SYSYR SZSWZ TCTCA TDTCD TFATF TGTGO THTHA TJTJK TKTKL TLTLS TMTKM TNTUN TOTON TRTUR TTTTO TVTUV TWTWN TZTZA UAUKR UGUGA UMUMI USUSA UYURY UZUZB VAVAT VCVCT VEVEN VGVGB VIVIR VNVNM VUVUT WFWLF WSWSM YEYEM YTMYT ZAZAF ZMZMB ZWZWE";
const ALPHA3 = new Map(ISO_PAIRS.split(" ").map((p) => [p.slice(0, 2), p.slice(2)]));

/** @param {string | null | undefined} code ISO alpha-2 or alpha-3 */
export function toAlpha3(code) {
  if (!code) return null;
  const c = String(code).trim().toUpperCase();
  if (c.length === 3 && [...ALPHA3.values()].includes(c)) return c;
  return ALPHA3.get(c) ?? null;
}

// Persona id-class → PEXX sender idType (1 passport, 2 ID card, 4 others) and idSubType.
const ID_CLASS_TO_PEXX = {
  pp: { idType: "1", idSubType: "PASSPORT" },
  ppc: { idType: "1", idSubType: "PASSPORT" }, // passport card
  id: { idType: "2", idSubType: "ID_CARD" }, // national ID, e.g. Pakistan CNIC
  nric: { idType: "2", idSubType: "ID_CARD" },
  dl: { idType: "4", idSubType: "DRIVER_LICENSE" }, // PEXX idType has no licence value
  rp: { idType: "4", idSubType: "RESIDENCE_PERMIT" },
};

/** @param {string | null | undefined} idClass */
export function pexxIdType(idClass) {
  return (idClass && ID_CLASS_TO_PEXX[String(idClass).toLowerCase()]) || null;
}

// Extra sender fields PEXX requires per payout currency (Create Fiat Payout, personal sender).
// name, email, phone and phoneCountryCode are required for every currency.
const BASE = ["name", "email", "phone", "phoneCountryCode"];
export const PEXX_SENDER_REQUIRED = {
  PKR: [],
  PHP: [],
  VND: [],
  IDR: ["idSubType", "idValue", "nationality"],
  INR: ["dateOfBirth", "idSubType", "idValue", "nationality", "address", "city", "country"],
  GBP: [
    "firstName",
    "lastName",
    "dateOfBirth",
    "idType",
    "idValue",
    "nationality",
    "address",
    "postalCode",
    "city",
    "country",
  ],
  EUR: [
    "firstName",
    "lastName",
    "dateOfBirth",
    "idType",
    "idValue",
    "nationality",
    "city",
    "address",
    "zipCode",
  ],
  USD: [
    "firstName",
    "lastName",
    "dateOfBirth",
    "idType",
    "idValue",
    "nationality",
    "address",
    "city",
    "postalCode",
    "region",
    "country",
  ],
  CNY: [
    "firstName",
    "lastName",
    "dateOfBirth",
    "gender",
    "idType",
    "idValue",
    "idIssueCountry",
    "nationality",
    "country",
  ],
  AED: [
    "firstName",
    "lastName",
    "dateOfBirth",
    "idIssueDate",
    "idExpireDate",
    "idType",
    "idValue",
    "nationality",
    "zipCode",
  ],
};

const clean = (v) => (typeof v === "string" && v.trim() !== "" ? v.trim() : null);

/** The { data, included } document inside a Persona webhook event (inquiry.approved etc.). */
export function inquiryFromWebhookEvent(event) {
  const payload = event?.data?.attributes?.payload;
  return { data: payload?.data, included: payload?.included ?? [] };
}

// Inquiry fields arrive as { "name-first": { type, value } }.
function flattenFields(fields) {
  const out = {};
  for (const [k, v] of Object.entries(fields ?? {}))
    out[k] = v && typeof v === "object" && "value" in v ? v.value : v;
  return out;
}

/**
 * Build PEXX's personal sender object from an approved Persona inquiry
 * ({ data, included } from the webhook payload or GET /inquiries/{id}?include=verifications).
 * Returns { sender, missing, notes }:
 *   missing = fields this payout currency requires that Persona did not supply (ask in /pay),
 *   notes   = anything to check before sending.
 * Never guesses: phoneCountryCode comes from `extra`, which also carries what /pay collected.
 * @param {any} inquiryDoc
 * @param {string} payoutCurrency e.g. "GBP"
 * @param {Record<string, string>} [extra] fields collected by LamportPay (phoneCountryCode, nationality, address...)
 */
export function personaToPexxSender(inquiryDoc, payoutCurrency, extra = {}) {
  const inquiry = inquiryDoc?.data;
  const notes = [];
  if (inquiry?.attributes?.status !== "approved")
    notes.push(`inquiry status is ${inquiry?.attributes?.status ?? "unknown"}, not approved`);
  const govIds = (inquiryDoc?.included ?? []).filter(
    (r) => r.type === "verification/government-id" && r.attributes?.status === "passed",
  );
  if (govIds.length === 0)
    notes.push(
      "no passed Government ID verification included (check the webhook's included setting)",
    );
  govIds.sort((a, b) =>
    String(b.attributes?.["completed-at"] ?? "").localeCompare(
      String(a.attributes?.["completed-at"] ?? ""),
    ),
  );
  const v = govIds[0]?.attributes ?? {};
  const f = flattenFields(inquiry?.attributes?.fields);
  const pick = (...vals) => vals.map(clean).find((x) => x) ?? null;

  const id = pexxIdType(v["id-class"]);
  if (v["id-class"] && !id) notes.push(`ID class "${v["id-class"]}" has no PEXX idType`);
  const issueCountry = toAlpha3(v["country-code"]);
  const nationality = toAlpha3(extra.nationality) ?? toAlpha3(v.nationality);
  if (!nationality && issueCountry)
    notes.push("nationality not on the ID; ask in /pay (issuing country is not nationality)");
  const sex = clean(v.sex)?.toUpperCase();
  const postal = pick(extra.postalCode, v["address-postal-code"], f["address-postal-code"]);
  const state = pick(extra.state, v["address-subdivision"], f["address-subdivision"]);
  const firstName = pick(v["name-first"], f["name-first"]);
  const lastName = pick(v["name-last"], f["name-last"]);
  const phone = pick(extra.phone, f["phone-number"]);

  const sender = {
    accountType: "PERSONAL",
    name: [firstName, lastName].filter(Boolean).join(" ") || null,
    firstName,
    lastName,
    email: pick(extra.email, f["email-address"]),
    phone,
    phoneCountryCode: clean(extra.phoneCountryCode),
    dateOfBirth: pick(v.birthdate, f.birthdate),
    gender: sex?.startsWith("M") ? "M" : sex?.startsWith("F") ? "F" : null,
    idType: id?.idType ?? null,
    idSubType: id?.idSubType ?? null,
    idValue: pick(v["identification-number"], v["document-number"], f["identification-number"]),
    idIssueCountry: issueCountry,
    idIssueDate: clean(v["issue-date"]),
    idExpireDate: clean(v["expiration-date"]),
    nationality,
    address: pick(extra.address, v["address-street-1"], f["address-street-1"]),
    city: pick(extra.city, v["address-city"], f["address-city"]),
    postalCode: postal,
    zipCode: postal, // EUR and AED name it zipCode
    state,
    region: state, // USD names it region
    country: toAlpha3(extra.country) ?? toAlpha3(f["address-country-code"]),
  };
  for (const k of Object.keys(sender)) if (sender[k] === null) delete sender[k];

  const cur = String(payoutCurrency).toUpperCase();
  const extraRequired = PEXX_SENDER_REQUIRED[cur];
  if (!extraRequired)
    notes.push(`no sender rules recorded for ${cur}; check PEXX's Create Fiat Payout page`);
  const missing = [...BASE, ...(extraRequired ?? [])].filter((k) => !(k in sender));
  return { sender, missing, notes };
}

// ---- Persona webhook signature (docs.withpersona.com/webhooks-best-practices) ----
// Header: one or more space-separated "t=<unix>,v1=<hex>" sets (several while a secret rotates).
// Signed: HMAC-SHA256(secret, `${t}.${rawBody}`), hex. Accept if any v1 matches.

/** @param {string} header @param {string} rawBody @param {string} secret @param {number} [toleranceSec] @param {number} [nowSec] */
export function verifyPersonaSignature(
  header,
  rawBody,
  secret,
  toleranceSec = 300,
  nowSec = Math.floor(Date.now() / 1000),
) {
  if (!header || !secret) return false;
  for (const set of header.trim().split(/\s+/)) {
    const parts = Object.fromEntries(set.split(",").map((kv) => kv.split("=", 2)));
    const t = Number(parts.t);
    if (!parts.v1 || !Number.isFinite(t) || Math.abs(nowSec - t) > toleranceSec) continue;
    const expected = createHmac("sha256", secret).update(`${parts.t}.${rawBody}`).digest("hex");
    const a = Buffer.from(expected, "hex");
    const b = Buffer.from(parts.v1, "hex");
    if (a.length === b.length && timingSafeEqual(a, b)) return true;
  }
  return false;
}

// ---- PEXX request signing (docs.pexx.com/docs/auth) ----

/** minifyJson: top-level keys sorted, nested objects kept as they are, nulls kept. */
export function pexxMinifyJson(body) {
  if (body === undefined || body === null || body === "") return "";
  const sorted = {};
  for (const k of Object.keys(body).sort()) sorted[k] = body[k];
  return JSON.stringify(sorted);
}

export const sha256Hex = (s) => createHash("sha256").update(s, "utf8").digest("hex");

/** Body hash as PEXX signs it: an empty body is the empty string, else sha256(minifyJson(body)). */
export function pexxBodyHash(body) {
  const m = pexxMinifyJson(body);
  return m === "" ? "" : sha256Hex(m);
}

/** String to sign for access-token / refresh-token. */
export function pexxTokenStringToSign({
  method,
  path,
  body,
  apiKey,
  merchantCode,
  timestamp,
  nonce,
}) {
  return [
    method.toUpperCase(),
    path,
    pexxBodyHash(body),
    apiKey,
    merchantCode,
    timestamp,
    nonce,
  ].join(":");
}

/** String to sign for business calls (/apis/v1/**). */
export function pexxBusinessStringToSign({ method, path, accessToken, body, timestamp, nonce }) {
  return [method.toUpperCase(), path, accessToken, pexxBodyHash(body), timestamp, nonce].join(":");
}

/** SHA256withRSA over the token string, Base64. privateKeyB64 = single-line Base64 PKCS#8. */
export function pexxRsaSign(stringToSign, privateKeyB64) {
  const key = createPrivateKey({
    key: Buffer.from(privateKeyB64, "base64"),
    format: "der",
    type: "pkcs8",
  });
  return createSign("RSA-SHA256").update(stringToSign, "utf8").sign(key, "base64");
}

/** HmacSHA512 keyed with the token call's secretKey, Base64. */
export function pexxHmacSign(stringToSign, secretKey) {
  return createHmac("sha512", secretKey).update(stringToSign, "utf8").digest("base64");
}
