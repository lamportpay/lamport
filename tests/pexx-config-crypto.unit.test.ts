import { randomBytes } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";

import {
  getPexxConfig,
  PEXX_LIVE_UNLOCKED,
  PEXX_SANDBOX_URL,
  pexxPayoutCurrencies,
  pexxSetupReport,
  pexxTestModeOn,
} from "@/lib/pexx/config.server";
import { pexxFundingFor } from "@/lib/pexx/funding.server";
import {
  decryptSenderProfile,
  encryptSenderProfile,
  senderProfileKey,
} from "@/lib/pexx/profile-crypto.server";

const ready = {
  PEXX_ENABLED: "1",
  PEXX_API_KEY: "key",
  PEXX_MERCHANT_CODE: "M1",
  PEXX_PRIVATE_KEY: "MIIEvQIBADANBgkqhkiG9w0BAQEFAASC",
};

describe("PEXX configuration", () => {
  const saved = process.env["LAMPORTPAY_MODE"];
  afterEach(() => {
    if (saved === undefined) delete process.env["LAMPORTPAY_MODE"];
    else process.env["LAMPORTPAY_MODE"] = saved;
  });

  it("is off unless PEXX_ENABLED=1", () => {
    expect(getPexxConfig({}).configured).toBe(false);
  });

  it("uses the sandbox by default and reports missing keys", () => {
    delete process.env["LAMPORTPAY_MODE"];
    const config = getPexxConfig(ready);
    expect(config.configured && config.apiUrl).toBe(PEXX_SANDBOX_URL);
    expect(config.configured && config.deductionCurrency).toBe("USDC");
    const missing = getPexxConfig({ ...ready, PEXX_API_KEY: "" });
    expect(!missing.configured && missing.reason).toMatch(/PEXX_API_KEY/);
  });

  it("refuses the production PEXX host and any non-HTTPS URL", () => {
    delete process.env["LAMPORTPAY_MODE"];
    expect(
      getPexxConfig({ ...ready, PEXX_API_URL: "https://saas.backend.pexx.com" }).configured,
    ).toBe(false);
    expect(getPexxConfig({ ...ready, PEXX_API_URL: "http://qa.saas.pexx.com" }).configured).toBe(
      false,
    );
  });

  it("never configures PEXX in LIVE MODE while the code lock is closed", () => {
    expect(PEXX_LIVE_UNLOCKED).toBe(false);
    process.env["LAMPORTPAY_MODE"] = "live";
    const config = getPexxConfig(ready);
    expect(!config.configured && config.reason).toMatch(/TEST MODE only/);
  });

  it("limits PEXX currencies to the supported ones and reports no secret values", () => {
    expect(pexxPayoutCurrencies({ PEXX_PAYOUT_CURRENCIES: "pkr, inr,XXX" })).toEqual([
      "PKR",
      "INR",
    ]);
    delete process.env["LAMPORTPAY_MODE"];
    const report = JSON.stringify(
      pexxSetupReport({ ...ready, PEXX_WEBHOOK_SECRET: "whsec_secret" }),
    );
    expect(report).not.toContain("whsec_secret");
    expect(report).not.toContain(ready.PEXX_PRIVATE_KEY);
  });
});

describe("admin menu item", () => {
  it("shows only in TEST mode with PEXX switched on", () => {
    expect(pexxTestModeOn("test", { PEXX_ENABLED: "1" })).toBe(true);
    expect(pexxTestModeOn("test", {})).toBe(false);
    expect(pexxTestModeOn("test", { PEXX_ENABLED: "0" })).toBe(false);
    expect(pexxTestModeOn("live", { PEXX_ENABLED: "1" })).toBe(false);
    expect(pexxTestModeOn("live", {})).toBe(false);
  });
});

describe("funding stub", () => {
  it("simulates funding in TEST MODE and refuses LIVE MODE", () => {
    expect(pexxFundingFor("test").status).toBe("simulated");
    expect(() => pexxFundingFor("live")).toThrow(/not available with real money/);
  });
});

describe("saved sender details encryption", () => {
  const key = randomBytes(32);
  const profile = { firstName: "Ali", idValue: "AB123456" };

  it("round-trips for the same user and key", () => {
    const ct = encryptSenderProfile(profile, "user-1", key);
    expect(ct.startsWith("v1:")).toBe(true);
    expect(ct).not.toContain("AB123456");
    expect(decryptSenderProfile(ct, "user-1", key)).toEqual(profile);
  });

  it("does not decrypt for another user, another key or a changed ciphertext", () => {
    const ct = encryptSenderProfile(profile, "user-1", key);
    expect(() => decryptSenderProfile(ct, "user-2", key)).toThrow();
    expect(() => decryptSenderProfile(ct, "user-1", randomBytes(32))).toThrow();
    const raw = Buffer.from(ct.slice(3), "base64");
    raw[raw.length - 1] ^= 1;
    expect(() => decryptSenderProfile(`v1:${raw.toString("base64")}`, "user-1", key)).toThrow();
  });

  it("needs a 32-byte Base64 key", () => {
    expect(() => senderProfileKey({})).toThrow(/not set/);
    expect(() => senderProfileKey({ SENDER_PROFILE_ENCRYPTION_KEY: "c2hvcnQ=" })).toThrow(
      /32 bytes/,
    );
    expect(senderProfileKey({ SENDER_PROFILE_ENCRYPTION_KEY: key.toString("base64") }).length).toBe(
      32,
    );
  });
});
