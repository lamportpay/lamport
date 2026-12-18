/**
 * Bank details PEXX needs for the person being paid (`beneficiaryMethod`, personal account),
 * per payout currency ("Create Fiat Payout", read 17 Dec 2026). PEXX validates them again on
 * its side (business code 4004). CNY is left out, as in the Stables flow: it needs native-script
 * names and file binding. Patterns mirror PEXX's published rules where it gives them.
 */
export type BeneficiaryField = {
  key: string;
  label: string;
  /** Regular expression source the value must match (whole value). */
  pattern?: string;
  /** Fixed choices: value → label. */
  options?: { value: string; label: string }[];
  optional?: boolean;
  hint?: string;
};

const NAME_LETTERS = "^[A-Za-z. ]{1,100}$";
const DATE = "^\\d{4}-\\d{2}-\\d{2}$";

const firstLastDob: BeneficiaryField[] = [
  { key: "firstName", label: "First name", pattern: "^.{1,50}$" },
  { key: "lastName", label: "Last name", pattern: "^.{1,50}$" },
  { key: "dateOfBirth", label: "Date of birth", pattern: DATE, hint: "YYYY-MM-DD" },
];

export const PEXX_BENEFICIARY_FIELDS: Readonly<Record<string, readonly BeneficiaryField[]>> = {
  PKR: [
    { key: "name", label: "Account holder name", pattern: "^.{1,100}$" },
    {
      key: "accountNumber",
      label: "IBAN",
      pattern: "^PK[0-9A-Z]{2,22}$",
      hint: "Starts with PK, up to 24 characters",
    },
    {
      key: "bankCode",
      label: "Bank code",
      pattern: "^[A-Za-z0-9_-]{1,20}$",
      hint: "PEXX bank code list",
    },
  ],
  PHP: [
    { key: "name", label: "Account holder name", pattern: NAME_LETTERS },
    { key: "accountNumber", label: "Account number", pattern: "^[0-9A-Za-z]{1,34}$" },
    {
      key: "bankCode",
      label: "Bank code",
      pattern: "^[A-Za-z0-9_-]{1,20}$",
      hint: "PEXX bank code list",
    },
  ],
  IDR: [
    { key: "name", label: "Account holder name", pattern: NAME_LETTERS },
    { key: "accountNumber", label: "Account number", pattern: "^\\d{10,16}$" },
    {
      key: "bankCode",
      label: "Bank code",
      pattern: "^[A-Za-z0-9_-]{1,20}$",
      hint: "PEXX bank code list",
    },
  ],
  INR: [
    { key: "name", label: "Account holder name", pattern: "^.{1,100}$" },
    { key: "accountNumber", label: "Account number", pattern: "^\\d{9,18}$", optional: true },
    { key: "ifsc", label: "IFSC", pattern: "^[A-Z]{4}0[A-Z0-9]{6}$", optional: true },
    {
      key: "vpa",
      label: "UPI ID",
      pattern: "^[A-Za-z0-9._-]{2,256}@[A-Za-z]{2,64}$",
      optional: true,
      hint: "Either a UPI ID, or account number and IFSC",
    },
  ],
  VND: [
    { key: "name", label: "Account holder name", pattern: "^.{1,128}$" },
    { key: "firstName", label: "First name", pattern: "^.{1,50}$" },
    { key: "lastName", label: "Last name", pattern: "^.{1,50}$" },
    { key: "accountNumber", label: "Account number", pattern: "^[0-9A-Za-z]{1,34}$" },
    {
      key: "bankCode",
      label: "Bank code",
      pattern: "^[A-Za-z0-9_-]{1,20}$",
      hint: "PEXX bank code list",
    },
  ],
  GBP: [
    ...firstLastDob,
    { key: "bankBranchCode", label: "Sort code", pattern: "^\\d{6}$" },
    { key: "bankAccountNumber", label: "Account number", pattern: "^\\d{8}$" },
  ],
  EUR: [
    ...firstLastDob,
    {
      key: "bankAccountType",
      label: "Account type",
      options: [
        { value: "1", label: "Private" },
        { value: "3", label: "Savings" },
        { value: "4", label: "Current" },
        { value: "5", label: "Checking" },
      ],
    },
    { key: "bankAccountNumber", label: "IBAN", pattern: "^[A-Z]{2}[0-9A-Z]{13,32}$" },
    { key: "swiftCode", label: "SWIFT / BIC", pattern: "^[A-Z0-9]{8,11}$" },
  ],
  USD: [
    ...firstLastDob,
    { key: "bankCode", label: "ABA routing number", pattern: "^\\d{9}$" },
    {
      key: "bankAccountType",
      label: "Account type",
      options: [
        { value: "3", label: "Savings" },
        { value: "4", label: "Current" },
        { value: "5", label: "Checking" },
      ],
    },
    { key: "bankAccountNumber", label: "Account number", pattern: "^[0-9A-Za-z]{1,50}$" },
    { key: "phoneCountryCode", label: "Phone country code", pattern: "^\\+\\d{1,4}$", hint: "+1" },
    { key: "mobileNumber", label: "Mobile number", pattern: "^\\d{9,11}$" },
    {
      key: "idType",
      label: "ID type",
      options: [
        { value: "1", label: "Passport" },
        { value: "2", label: "ID card" },
      ],
    },
    { key: "idNumber", label: "ID number", pattern: "^[0-9A-Za-z]{1,20}$" },
    {
      key: "nationality",
      label: "Nationality",
      pattern: "^[A-Z]{3}$",
      hint: "3 letters, e.g. USA",
    },
    { key: "address", label: "Address", pattern: "^.{1,50}$" },
    { key: "city", label: "City", pattern: "^.{1,50}$" },
    { key: "zipCode", label: "ZIP code", pattern: "^\\d{5}$" },
    {
      key: "region",
      label: "Region",
      options: ["Northeast", "Southwest", "West", "Southeast", "Midwest"].map((r) => ({
        value: r,
        label: r,
      })),
    },
  ],
};

/** Payout currencies this integration can send through PEXX (bank transfer, personal). */
export const PEXX_SUPPORTED_CURRENCIES = Object.keys(PEXX_BENEFICIARY_FIELDS);

export type BeneficiaryIssue = { field: string | null; message: string };

/** Check the entered bank details against PEXX's rules for the currency. */
export function validateBeneficiary(
  currency: string,
  input: Record<string, string>,
): BeneficiaryIssue[] {
  const fields = PEXX_BENEFICIARY_FIELDS[currency.toUpperCase()];
  if (!fields)
    return [{ field: null, message: `${currency} payouts through PEXX are not set up.` }];
  const issues: BeneficiaryIssue[] = [];
  const known = new Set(fields.map((f) => f.key));
  for (const key of Object.keys(input)) {
    if (!known.has(key)) issues.push({ field: key, message: "Not a field for this currency." });
  }
  for (const field of fields) {
    const value = (input[field.key] ?? "").trim();
    if (!value) {
      if (!field.optional)
        issues.push({ field: field.key, message: `${field.label} is required.` });
      continue;
    }
    if (field.options && !field.options.some((o) => o.value === value)) {
      issues.push({ field: field.key, message: `Choose a ${field.label.toLowerCase()}.` });
    } else if (field.pattern && !new RegExp(field.pattern).test(value)) {
      issues.push({ field: field.key, message: `${field.label} is not in the expected format.` });
    }
  }
  if (currency.toUpperCase() === "INR") {
    const vpa = (input["vpa"] ?? "").trim();
    const account = (input["accountNumber"] ?? "").trim();
    const ifsc = (input["ifsc"] ?? "").trim();
    if (vpa && (account || ifsc)) {
      issues.push({ field: "vpa", message: "Give a UPI ID or bank account details, not both." });
    } else if (!vpa && !(account && ifsc)) {
      issues.push({ field: null, message: "Give a UPI ID, or the account number and IFSC." });
    }
  }
  return issues;
}

/** PEXX's beneficiaryMethod object: the entered fields, trimmed, plus fixed values. */
export function buildBeneficiaryMethod(
  currency: string,
  input: Record<string, string>,
): Record<string, string> {
  const method: Record<string, string> = { accountType: "PERSONAL" };
  for (const field of PEXX_BENEFICIARY_FIELDS[currency.toUpperCase()] ?? []) {
    const value = (input[field.key] ?? "").trim();
    if (value) method[field.key] = value;
  }
  const cur = currency.toUpperCase();
  if (cur === "INR") method["transactionType"] = "IMPS";
  // PEXX lists the USD personal fields "when payoutMethod = BANK_TRANSFER"; where the field
  // sits is not documented, so it is sent here. Check in the sandbox (docs/integrations/pexx-payouts.md).
  if (cur === "USD") method["payoutMethod"] = "BANK_TRANSFER";
  return method;
}

/** What LamportPay keeps about the beneficiary: a name and the last 4 characters only. */
export function beneficiarySummary(
  currency: string,
  input: Record<string, string>,
): { name: string; account_last4: string | null } {
  const name =
    (input["name"] ?? "").trim() ||
    `${(input["firstName"] ?? "").trim()} ${(input["lastName"] ?? "").trim()}`.trim();
  const account = (
    input["accountNumber"] ??
    input["bankAccountNumber"] ??
    input["vpa"] ??
    ""
  ).trim();
  void currency;
  return { name, account_last4: account ? account.slice(-4) : null };
}
