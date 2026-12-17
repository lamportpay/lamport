/**
 * The sender PEXX needs on every payout ("Create Fiat Payout", personal sender object; read
 * 17 Dec 2026). PEXX keeps no customer account: the sender travels inline on each call.
 *
 * Data plan agreed with the owner (24 Nov): take what the KYC provider returns (Persona, see
 * scripts/lib/persona-pexx.mjs), ask the rest once in /pay, store it encrypted with the user
 * (service.server.ts saveSenderProfile, profile-crypto.server.ts) and reuse it. LamportPay keeps only what PEXX needs; ID images and
 * selfies stay with the KYC provider. Field names here are PEXX's, so the Persona mapping
 * plugs in unchanged.
 */
import { z } from "zod";

import { toAlpha3 } from "./iso";

/** What LamportPay stores about the sender (all optional; each payout currency needs a subset). */
export type SenderProfile = {
  firstName?: string;
  lastName?: string;
  email?: string;
  /** Full international number, e.g. +923001234567. */
  phone?: string;
  /** e.g. +92 */
  phoneCountryCode?: string;
  /** YYYY-MM-DD */
  dateOfBirth?: string;
  gender?: "M" | "F";
  /** PEXX idType: 1 passport, 2 identification card, 4 others, 5 work permit. */
  idType?: "1" | "2" | "4" | "5";
  idSubType?: "PASSPORT" | "ID_CARD" | "DRIVER_LICENSE" | "RESIDENCE_PERMIT";
  idValue?: string;
  /** alpha-3 */
  idIssueCountry?: string;
  idIssueDate?: string;
  idExpireDate?: string;
  /** alpha-3 */
  nationality?: string;
  address?: string;
  city?: string;
  postalCode?: string;
  state?: string;
  /** alpha-3 country of residence. */
  country?: string;
};

export const SENDER_FIELDS = [
  "firstName",
  "lastName",
  "email",
  "phone",
  "phoneCountryCode",
  "dateOfBirth",
  "gender",
  "idType",
  "idSubType",
  "idValue",
  "idIssueCountry",
  "idIssueDate",
  "idExpireDate",
  "nationality",
  "address",
  "city",
  "postalCode",
  "state",
  "country",
] as const satisfies readonly (keyof SenderProfile)[];

export type SenderField = (typeof SENDER_FIELDS)[number];

/** How the sender-details form shows each field (labels, inputs, choices). */
export const SENDER_FIELD_UI: Readonly<
  Record<
    SenderField,
    {
      label: string;
      kind: "text" | "email" | "date" | "select";
      hint?: string;
      options?: { value: string; label: string }[];
    }
  >
> = {
  firstName: { label: "First name", kind: "text" },
  lastName: { label: "Last name", kind: "text" },
  email: { label: "Email", kind: "email" },
  phone: { label: "Phone", kind: "text", hint: "International, e.g. +923001234567" },
  phoneCountryCode: { label: "Calling code", kind: "text", hint: "e.g. +92" },
  dateOfBirth: { label: "Date of birth", kind: "date" },
  gender: {
    label: "Gender",
    kind: "select",
    options: [
      { value: "M", label: "Male" },
      { value: "F", label: "Female" },
    ],
  },
  idType: {
    label: "ID type",
    kind: "select",
    options: [
      { value: "1", label: "Passport" },
      { value: "2", label: "Identity card" },
      { value: "5", label: "Work permit" },
      { value: "4", label: "Other" },
    ],
  },
  idSubType: {
    label: "ID document",
    kind: "select",
    options: [
      { value: "PASSPORT", label: "Passport" },
      { value: "ID_CARD", label: "ID card" },
      { value: "DRIVER_LICENSE", label: "Driver licence" },
      { value: "RESIDENCE_PERMIT", label: "Residence permit" },
    ],
  },
  idValue: { label: "ID number", kind: "text" },
  idIssueCountry: { label: "ID issued in", kind: "text", hint: "Country code, e.g. PK" },
  idIssueDate: { label: "ID issue date", kind: "date" },
  idExpireDate: { label: "ID expiry date", kind: "date" },
  nationality: { label: "Nationality", kind: "text", hint: "Country code, e.g. PK" },
  address: { label: "Street address", kind: "text" },
  city: { label: "City", kind: "text" },
  postalCode: { label: "Postal code", kind: "text" },
  state: { label: "State or region", kind: "text" },
  country: { label: "Country of residence", kind: "text", hint: "Country code, e.g. PK" },
};

/**
 * Sender fields required on top of the base (name, email, phone, phoneCountryCode), per payout
 * currency, in PEXX's own names. `zipCode` and `region` are filled from postalCode and state.
 */
export const PEXX_SENDER_REQUIRED: Readonly<Record<string, readonly string[]>> = {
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

const BASE_REQUIRED = ["name", "email", "phone", "phoneCountryCode"] as const;

/** PEXX's name for a field → the profile field that fills it. */
const SOURCE: Record<string, SenderField> = {
  zipCode: "postalCode",
  region: "state",
};

/** The profile field behind a PEXX sender field (`name` needs both names). */
function profileFieldsFor(pexxField: string): SenderField[] {
  if (pexxField === "name") return ["firstName", "lastName"];
  return [SOURCE[pexxField] ?? (pexxField as SenderField)];
}

const present = (value: unknown) => typeof value === "string" && value.trim() !== "";

/**
 * Profile fields still missing for a payout in `currency` (what /pay must ask once).
 * Null when PEXX's rules for the currency are not recorded (the payout is refused).
 */
export function missingSenderFields(
  profile: SenderProfile,
  currency: string,
): SenderField[] | null {
  const extra = PEXX_SENDER_REQUIRED[currency.toUpperCase()];
  if (!extra) return null;
  const missing = new Set<SenderField>();
  for (const pexxField of [...BASE_REQUIRED, ...extra]) {
    for (const field of profileFieldsFor(pexxField)) {
      if (!present(profile[field])) missing.add(field);
    }
  }
  return SENDER_FIELDS.filter((f) => missing.has(f));
}

/**
 * PEXX's personal sender object for `currency`: the base fields plus exactly the extra fields
 * that currency requires (nothing more leaves LamportPay). Throws when a field is missing.
 */
export function buildPexxSender(profile: SenderProfile, currency: string): Record<string, string> {
  const missing = missingSenderFields(profile, currency);
  if (missing === null) throw new Error(`No PEXX sender rules are recorded for ${currency}.`);
  if (missing.length > 0) throw new Error(`Sender details missing: ${missing.join(", ")}.`);
  const value = (field: SenderField) => (profile[field] ?? "").trim();
  const sender: Record<string, string> = {
    accountType: "PERSONAL",
    name: `${value("firstName")} ${value("lastName")}`.trim(),
    email: value("email"),
    phone: value("phone"),
    phoneCountryCode: value("phoneCountryCode"),
  };
  for (const pexxField of PEXX_SENDER_REQUIRED[currency.toUpperCase()] ?? []) {
    sender[pexxField] = value(profileFieldsFor(pexxField)[0]!);
  }
  return sender;
}

// ---- Input validation (what /pay sends when it asks for the missing fields) ----

const date = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use the date format YYYY-MM-DD.")
  .refine((v) => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)), "Not a real date.");
const country = z
  .string()
  .trim()
  .transform((v, ctx) => {
    const code = toAlpha3(v);
    if (!code) ctx.addIssue({ code: "custom", message: "Use a country code such as PAK or PK." });
    return code ?? "";
  });
const text = (max: number) => z.string().trim().min(1).max(max);

/** A partial update of the sender profile; empty strings are refused (send the field or omit it). */
export const SenderProfileInput = z
  .object({
    firstName: text(50),
    lastName: text(50),
    email: z.string().trim().email().max(254),
    phone: z
      .string()
      .trim()
      .regex(/^\+\d{6,15}$/, "Phone must be international, e.g. +923001234567."),
    phoneCountryCode: z
      .string()
      .trim()
      .regex(/^\+\d{1,4}$/, "Country calling code, e.g. +92."),
    dateOfBirth: date,
    gender: z.enum(["M", "F"]),
    idType: z.enum(["1", "2", "4", "5"]),
    idSubType: z.enum(["PASSPORT", "ID_CARD", "DRIVER_LICENSE", "RESIDENCE_PERMIT"]),
    idValue: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9-]{3,30}$/, "ID number: letters, digits and dashes only."),
    idIssueCountry: country,
    idIssueDate: date,
    idExpireDate: date,
    nationality: country,
    address: text(100),
    city: text(50),
    postalCode: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9 -]{2,12}$/, "Postal code: letters, digits, spaces and dashes."),
    state: text(50),
    country,
  })
  .partial()
  .strict();

export type SenderProfileUpdate = z.infer<typeof SenderProfileInput>;

/** A profile with only the field names it holds (for showing the user what is on file). */
export function fieldsPresent(profile: SenderProfile): SenderField[] {
  return SENDER_FIELDS.filter((f) => present(profile[f]));
}
