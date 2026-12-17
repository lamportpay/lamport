import { describe, expect, it } from "vitest";

import {
  beneficiarySummary,
  buildBeneficiaryMethod,
  validateBeneficiary,
} from "@/lib/pexx/beneficiary";
import { toAlpha3 } from "@/lib/pexx/iso";
import { payoutProviderFor } from "@/lib/pexx/routing";
import { routingTable } from "@/lib/pexx/routing-table";
import {
  buildPexxSender,
  missingSenderFields,
  SenderProfileInput,
  type SenderProfile,
} from "@/lib/pexx/sender";
import { canMovePexxState, fromPexxStatus } from "@/lib/pexx/status";

const base: SenderProfile = {
  firstName: "Ali",
  lastName: "Khan",
  email: "ali@example.com",
  phone: "+923001234567",
  phoneCountryCode: "+92",
};

describe("PEXX statuses", () => {
  it("maps PEXX statuses to payout states", () => {
    expect(fromPexxStatus("INIT")).toBe("processing");
    expect(fromPexxStatus("SENDING")).toBe("processing");
    expect(fromPexxStatus("PAID")).toBe("paid");
    expect(fromPexxStatus("CANCELLED")).toBe("cancelled");
    expect(fromPexxStatus("REVERSED")).toBe("reversed");
    expect(fromPexxStatus("WHATEVER")).toBe("unknown");
  });

  it("only moves forward; paid can still be reversed", () => {
    expect(canMovePexxState("processing", "paid")).toBe(true);
    expect(canMovePexxState("paid", "processing")).toBe(false);
    expect(canMovePexxState("paid", "reversed")).toBe(true);
    expect(canMovePexxState("cancelled", "paid")).toBe(false);
  });
});

describe("routing by country", () => {
  const on = { mode: "test" as const, pexxEnabled: true, pexxCurrencies: ["PKR", "INR", "PHP"] };

  it("sends PEXX currencies to PEXX and everything else to Stables", () => {
    expect(payoutProviderFor({ country: "PK" }, on).provider).toBe("pexx");
    expect(payoutProviderFor({ country: "in" }, on).currency).toBe("INR");
    expect(payoutProviderFor({ country: "NG" }, on).provider).toBe("stables");
    expect(
      payoutProviderFor({ country: "CN", currency: "CNY" }, { ...on, pexxCurrencies: ["CNY"] })
        .provider,
    ).toBe("stables");
  });

  it("stays on Stables when PEXX is off or in LIVE MODE", () => {
    expect(payoutProviderFor({ country: "PK" }, { ...on, pexxEnabled: false }).provider).toBe(
      "stables",
    );
    expect(payoutProviderFor({ country: "PK" }, { ...on, mode: "live" }).provider).toBe("stables");
  });

  it("lists PEXX countries first in the routing table", () => {
    const table = routingTable(on);
    expect(table[0]?.provider).toBe("pexx");
    expect(table.find((r) => r.country === "PK")?.provider).toBe("pexx");
  });
});

describe("sender details", () => {
  it("needs only the base fields for PKR and more for INR", () => {
    expect(missingSenderFields(base, "PKR")).toEqual([]);
    expect(missingSenderFields(base, "INR")!.length).toBeGreaterThan(0);
    expect(missingSenderFields(base, "XYZ")).toBeNull();
  });

  it("builds a sender with exactly the fields the currency needs", () => {
    expect(buildPexxSender(base, "PKR")).toEqual({
      accountType: "PERSONAL",
      name: "Ali Khan",
      email: "ali@example.com",
      phone: "+923001234567",
      phoneCountryCode: "+92",
    });
    expect(() => buildPexxSender(base, "INR")).toThrow(/missing/);
  });

  it("validates the form input and turns country codes into alpha-3", () => {
    const ok = SenderProfileInput.safeParse({
      nationality: "PK",
      idIssueCountry: "pak",
      dateOfBirth: "1990-01-31",
    });
    expect(ok.success && ok.data).toEqual({
      nationality: "PAK",
      idIssueCountry: "PAK",
      dateOfBirth: "1990-01-31",
    });
    expect(SenderProfileInput.safeParse({ phone: "03001234567" }).success).toBe(false);
    expect(SenderProfileInput.safeParse({ nationality: "ZZ" }).success).toBe(false);
    expect(SenderProfileInput.safeParse({ unknownField: "x" }).success).toBe(false);
    expect(toAlpha3("pk")).toBe("PAK");
  });
});

describe("bank details", () => {
  it("checks PKR details against PEXX's rules", () => {
    expect(
      validateBeneficiary("PKR", {
        name: "Sara Ali",
        accountNumber: "PK36SCBL0000001123456702",
        bankCode: "SCBL",
      }),
    ).toEqual([]);
    const issues = validateBeneficiary("PKR", { name: "Sara", accountNumber: "123", extra: "x" });
    expect(issues.map((i) => i.field)).toEqual(
      expect.arrayContaining(["extra", "accountNumber", "bankCode"]),
    );
  });

  it("wants a UPI ID or account plus IFSC for INR, not both", () => {
    expect(validateBeneficiary("INR", { name: "Ravi", vpa: "ravi@upi" })).toEqual([]);
    expect(validateBeneficiary("INR", { name: "Ravi" }).length).toBe(1);
  });

  it("adds PEXX's fixed values and keeps only name and last 4 for our records", () => {
    expect(buildBeneficiaryMethod("INR", { name: "Ravi", vpa: "ravi@upi" })).toMatchObject({
      accountType: "PERSONAL",
      transactionType: "IMPS",
    });
    expect(buildBeneficiaryMethod("USD", { firstName: "A" })["payoutMethod"]).toBe("BANK_TRANSFER");
    expect(
      beneficiarySummary("PKR", { name: "Sara", accountNumber: "PK36SCBL0000001123456702" }),
    ).toEqual({
      name: "Sara",
      account_last4: "6702",
    });
  });
});
