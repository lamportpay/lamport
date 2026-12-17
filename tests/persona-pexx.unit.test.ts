import { createHmac, generateKeyPairSync, createVerify } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  inquiryFromWebhookEvent,
  personaToPexxSender,
  pexxBodyHash,
  pexxBusinessStringToSign,
  pexxHmacSign,
  pexxIdType,
  pexxMinifyJson,
  pexxRsaSign,
  pexxTokenStringToSign,
  toAlpha3,
  verifyPersonaSignature,
} from "../scripts/lib/persona-pexx.mjs";

// Shaped like GET /inquiries/{id}?include=verifications (Persona API 2026-09-29). Invented values.
function inquiry(
  gov: Record<string, unknown>,
  fields: Record<string, unknown> = {},
  status = "approved",
) {
  return {
    data: {
      id: "inq_test",
      type: "inquiry",
      attributes: {
        status,
        fields: Object.fromEntries(
          Object.entries(fields).map(([k, v]) => [k, { type: "string", value: v }]),
        ),
      },
    },
    included: [
      { type: "verification/selfie", attributes: { status: "passed" } },
      {
        type: "verification/government-id",
        attributes: { status: "passed", "completed-at": "2026-12-17T10:00:00Z", ...gov },
      },
    ],
  };
}

const passport = {
  "id-class": "pp",
  "country-code": "GB",
  nationality: "GB",
  "name-first": "Alex",
  "name-last": "Example",
  birthdate: "1990-01-31",
  "identification-number": "123456789",
  "expiration-date": "2031-05-01",
};
const address = {
  "address-street-1": "1 Test Street",
  "address-city": "London",
  "address-postal-code": "SW1A 1AA",
  "address-country-code": "GB",
};

describe("country codes", () => {
  it("converts alpha-2 to alpha-3 and passes alpha-3 through", () => {
    expect(toAlpha3("GB")).toBe("GBR");
    expect(toAlpha3("pk")).toBe("PAK");
    expect(toAlpha3("AE")).toBe("ARE");
    expect(toAlpha3("IND")).toBe("IND");
    expect(toAlpha3("ZZ")).toBeNull();
    expect(toAlpha3(null)).toBeNull();
  });
});

describe("ID class", () => {
  it("maps Persona classes to PEXX idType and idSubType", () => {
    expect(pexxIdType("pp")).toEqual({ idType: "1", idSubType: "PASSPORT" });
    expect(pexxIdType("id")).toEqual({ idType: "2", idSubType: "ID_CARD" });
    expect(pexxIdType("dl")).toEqual({ idType: "4", idSubType: "DRIVER_LICENSE" });
    expect(pexxIdType("rp")).toEqual({ idType: "4", idSubType: "RESIDENCE_PERMIT" });
    expect(pexxIdType("visa")).toBeNull();
  });
});

const contact = { "email-address": "a@example.com", "phone-number": "+447700900123" };

describe("Persona inquiry → PEXX payout sender", () => {
  it("fills a GBP sender from a passport plus the address step", () => {
    const { sender, missing, notes } = personaToPexxSender(
      inquiry(passport, { ...address, ...contact }),
      "GBP",
      { phoneCountryCode: "+44" },
    );
    expect(missing).toEqual([]);
    expect(notes).toEqual([]);
    expect(sender).toMatchObject({
      accountType: "PERSONAL",
      name: "Alex Example",
      firstName: "Alex",
      lastName: "Example",
      email: "a@example.com",
      phone: "+447700900123",
      phoneCountryCode: "+44",
      dateOfBirth: "1990-01-31",
      idType: "1",
      idSubType: "PASSPORT",
      idValue: "123456789",
      idIssueCountry: "GBR",
      idExpireDate: "2031-05-01",
      nationality: "GBR",
      address: "1 Test Street",
      city: "London",
      postalCode: "SW1A 1AA",
      zipCode: "SW1A 1AA",
      country: "GBR",
    });
  });

  it("needs only name, email and phone for PKR", () => {
    const { missing } = personaToPexxSender(inquiry(passport, contact), "PKR", {
      phoneCountryCode: "+44",
    });
    expect(missing).toEqual([]);
  });

  it("lists what /pay must ask when a passport has no address step", () => {
    const { missing } = personaToPexxSender(inquiry(passport, contact), "GBP", {
      phoneCountryCode: "+44",
    });
    expect(missing).toEqual(["address", "postalCode", "city", "country"]);
  });

  it("flags nationality on a UK licence and takes it from /pay", () => {
    const dl = {
      ...passport,
      "id-class": "dl",
      nationality: null,
      "address-street-1": "2 Road",
      "address-city": "Leeds",
      "address-postal-code": "LS1 1AA",
    };
    const doc = inquiry(dl, { ...contact, "address-country-code": "GB" });
    const before = personaToPexxSender(doc, "GBP", { phoneCountryCode: "+44" });
    expect(before.sender.idSubType).toBe("DRIVER_LICENSE");
    expect(before.sender.address).toBe("2 Road");
    expect(before.missing).toEqual(["nationality"]);
    const after = personaToPexxSender(doc, "GBP", { phoneCountryCode: "+44", nationality: "GB" });
    expect(after.missing).toEqual([]);
    expect(after.sender.nationality).toBe("GBR");
  });

  it("maps a CNIC as an ID card and maps sex to gender", () => {
    const cnic = {
      ...passport,
      "id-class": "id",
      "country-code": "PK",
      nationality: null,
      sex: "Male",
    };
    const { sender, missing } = personaToPexxSender(inquiry(cnic, contact), "CNY", {
      phoneCountryCode: "+92",
    });
    expect(sender).toMatchObject({
      idType: "2",
      idSubType: "ID_CARD",
      idIssueCountry: "PAK",
      gender: "M",
    });
    expect(missing).toEqual(["nationality", "country"]);
  });

  it("reports the base fields when phone and its country code are missing", () => {
    const { missing } = personaToPexxSender(inquiry(passport, address), "PKR");
    expect(missing).toEqual(["email", "phone", "phoneCountryCode"]);
  });

  it("notes an inquiry that is not approved and ignores failed verifications", () => {
    const doc = inquiry(passport, address, "completed");
    (doc.included[1].attributes as Record<string, unknown>).status = "failed";
    const { notes, missing } = personaToPexxSender(doc, "GBP");
    expect(notes[0]).toMatch(/not approved/);
    expect(notes.join(" ")).toMatch(/no passed Government ID/);
    expect(missing).toContain("idValue");
  });

  it("reads the inquiry out of a webhook event", () => {
    const doc = inquiry(passport, address);
    const event = {
      data: { type: "event", attributes: { name: "inquiry.approved", payload: doc } },
    };
    expect(inquiryFromWebhookEvent(event)).toEqual(doc);
  });
});

describe("Persona webhook signature", () => {
  const secret = "wbhsec_test";
  const body = '{"data":{"type":"event"}}';
  const now = 1_800_000_000;
  const sig = (t: number, s = secret) =>
    createHmac("sha256", s).update(`${t}.${body}`).digest("hex");

  it("accepts a valid signature", () => {
    expect(verifyPersonaSignature(`t=${now},v1=${sig(now)}`, body, secret, 300, now)).toBe(true);
  });
  it("accepts any matching set while a secret rotates", () => {
    const header = `t=${now},v1=${sig(now, "old")} t=${now},v1=${sig(now)}`;
    expect(verifyPersonaSignature(header, body, secret, 300, now)).toBe(true);
  });
  it("rejects a changed body, a wrong secret and an old timestamp", () => {
    expect(verifyPersonaSignature(`t=${now},v1=${sig(now)}`, body + " ", secret, 300, now)).toBe(
      false,
    );
    expect(verifyPersonaSignature(`t=${now},v1=${sig(now, "x")}`, body, secret, 300, now)).toBe(
      false,
    );
    expect(
      verifyPersonaSignature(`t=${now - 600},v1=${sig(now - 600)}`, body, secret, 300, now),
    ).toBe(false);
    expect(verifyPersonaSignature("", body, secret)).toBe(false);
  });
});

describe("PEXX signing", () => {
  it("sorts only top-level keys and keeps nulls", () => {
    expect(pexxMinifyJson({ b: 1, a: { d: 1, c: 2 }, n: null })).toBe(
      '{"a":{"d":1,"c":2},"b":1,"n":null}',
    );
    expect(pexxMinifyJson(undefined)).toBe("");
  });

  it("hashes an empty body as the empty string", () => {
    expect(pexxBodyHash(undefined)).toBe("");
    expect(pexxBodyHash({ a: 1 })).toMatch(/^[0-9a-f]{64}$/);
  });

  it("builds both strings to sign in PEXX's order", () => {
    const h = pexxBodyHash({ grantType: "client_credentials", merchantCode: "M1" });
    expect(
      pexxTokenStringToSign({
        method: "post",
        path: "/apis/v1/access-token",
        body: { merchantCode: "M1", grantType: "client_credentials" },
        apiKey: "K",
        merchantCode: "M1",
        timestamp: "1",
        nonce: "n",
      }),
    ).toBe(`POST:/apis/v1/access-token:${h}:K:M1:1:n`);
    expect(
      pexxBusinessStringToSign({
        method: "POST",
        path: "/p",
        accessToken: "AT",
        body: undefined,
        timestamp: "1",
        nonce: "n",
      }),
    ).toBe("POST:/p:AT::1:n");
  });

  it("signs the token string with RSA-SHA256 that the public key verifies", () => {
    const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const b64 = privateKey.export({ type: "pkcs8", format: "der" }).toString("base64");
    const sig = pexxRsaSign("hello", b64);
    expect(createVerify("RSA-SHA256").update("hello").verify(publicKey, sig, "base64")).toBe(true);
  });

  it("signs business calls with HMAC-SHA512 in Base64", () => {
    expect(pexxHmacSign("x", "k")).toBe(createHmac("sha512", "k").update("x").digest("base64"));
  });
});
