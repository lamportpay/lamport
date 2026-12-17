import { createHmac, createVerify, generateKeyPairSync } from "node:crypto";
import { describe, expect, it } from "vitest";

import {
  pexxBodyHash,
  pexxBusinessStringToSign,
  pexxHmacSign,
  pexxMinifyJson,
  pexxNonce,
  pexxRsaSign,
  pexxTimestamp,
  pexxTokenStringToSign,
  sha256Hex,
  verifyPexxWebhook,
} from "@/lib/pexx/signing";

describe("PEXX request signing", () => {
  it("minifies JSON with top-level keys sorted and nested objects untouched", () => {
    expect(pexxMinifyJson({ b: 1, a: { z: 1, y: 2 } })).toBe('{"a":{"z":1,"y":2},"b":1}');
    expect(pexxMinifyJson(undefined)).toBe("");
    expect(pexxBodyHash(undefined)).toBe("");
    expect(pexxBodyHash({ a: 1 })).toBe(sha256Hex('{"a":1}'));
  });

  it("builds the token and business strings in PEXX's order", () => {
    const body = { merchantCode: "M1", grantType: "client_credentials" };
    expect(
      pexxTokenStringToSign({
        method: "post",
        path: "/apis/v1/access-token",
        body,
        apiKey: "K",
        merchantCode: "M1",
        timestamp: "1700000000",
        nonce: "n1",
      }),
    ).toBe(`POST:/apis/v1/access-token:${pexxBodyHash(body)}:K:M1:1700000000:n1`);
    expect(
      pexxBusinessStringToSign({
        method: "POST",
        path: "/apis/v1/fiat-payout/query",
        accessToken: "AT",
        body: { merchantReferenceIds: ["LP-1"] },
        timestamp: "1700000000",
        nonce: "n2",
      }),
    ).toBe(
      `POST:/apis/v1/fiat-payout/query:AT:${sha256Hex('{"merchantReferenceIds":["LP-1"]}')}:1700000000:n2`,
    );
  });

  it("RSA-signs with a single-line Base64 PKCS#8 key that the public key verifies", () => {
    const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const b64 = privateKey.export({ format: "der", type: "pkcs8" }).toString("base64");
    const signature = pexxRsaSign("hello", b64);
    expect(createVerify("RSA-SHA256").update("hello").verify(publicKey, signature, "base64")).toBe(
      true,
    );
  });

  it("HMAC-SHA512 signs in Base64", () => {
    expect(pexxHmacSign("x", "secret")).toBe(
      createHmac("sha512", "secret").update("x").digest("base64"),
    );
  });

  it("uses unix seconds and hyphen-free 32-character nonces", () => {
    expect(pexxTimestamp(1_700_000_000_999)).toBe("1700000000");
    expect(pexxNonce()).toMatch(/^[0-9a-f]{32}$/);
  });
});

describe("PEXX webhook verification", () => {
  const secret = "whsec_test";
  const body = '{"id":"evt_1","type":"payout.updated","data":{"merchantReferenceId":"LP-1"}}';
  const now = 1_800_000_000_000;
  const sign = (ts: string, raw = body) =>
    `sha256=${createHmac("sha256", secret).update(`${ts}.${raw}`).digest("hex")}`;

  it("accepts a fresh, correctly signed delivery", () => {
    const ts = String(now);
    expect(verifyPexxWebhook(body, ts, sign(ts), secret, now)).toEqual({ ok: true });
  });

  it("refuses a changed body, a wrong secret, an old timestamp and missing headers", () => {
    const ts = String(now);
    expect(verifyPexxWebhook(body + " ", ts, sign(ts), secret, now).ok).toBe(false);
    expect(verifyPexxWebhook(body, ts, sign(ts), "whsec_other", now).ok).toBe(false);
    const old = String(now - 6 * 60 * 1000);
    expect(verifyPexxWebhook(body, old, sign(old), secret, now).ok).toBe(false);
    expect(verifyPexxWebhook(body, null, sign(ts), secret, now).ok).toBe(false);
    expect(verifyPexxWebhook(body, ts, null, secret, now).ok).toBe(false);
    expect(verifyPexxWebhook(body, ts, "sha256=zz", secret, now).ok).toBe(false);
  });
});
