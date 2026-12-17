import { createHmac, createVerify, generateKeyPairSync } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";

import { createPexxClient, PexxApiError, resetPexxTokenCache } from "@/lib/pexx/client.server";
import { pexxBodyHash } from "@/lib/pexx/signing";

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const config = {
  configured: true as const,
  apiUrl: "https://qa.saas.pexx.com",
  apiKey: "api-key",
  merchantCode: "M1",
  privateKey: privateKey.export({ format: "der", type: "pkcs8" }).toString("base64"),
  deductionCurrency: "USDC",
};

type Call = { path: string; headers: Record<string, string>; body: string };

/** A fake PEXX: checks every signature like the real one would, answers from a script. */
function fakePexx(
  script: (call: Call, n: number) => { code: number; data?: unknown; msg?: string },
) {
  const calls: Call[] = [];
  let tokens = 0;
  const fetchImpl = (async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname;
    const headers = init.headers as Record<string, string>;
    const call = { path, headers, body: String(init.body) };
    calls.push(call);
    const ts = headers["X-TIMESTAMP"];
    const nonce = headers["X-NONCE"];
    const bodyHash = pexxBodyHash(JSON.parse(call.body));
    if (path.endsWith("access-token") || path.endsWith("refresh-token")) {
      const ok = createVerify("RSA-SHA256")
        .update(`POST:${path}:${bodyHash}:api-key:M1:${ts}:${nonce}`)
        .verify(publicKey, headers["X-SIGNATURE"]!, "base64");
      tokens += 1;
      const body = ok
        ? {
            code: 200,
            data: {
              accessToken: `AT${tokens}`,
              refreshToken: `RT${tokens}`,
              secretKey: `SK${tokens}`,
              accessTokenExpiresIn: 3600,
              refreshTokenExpiresIn: 86400,
            },
          }
        : { code: 1012, msg: "sign failed" };
      return Response.json(body);
    }
    const token = headers["PexxAuthorization"]!.replace("Bearer ", "");
    const expected = createHmac("sha512", `SK${token.slice(2)}`)
      .update(`POST:${path}:${token}:${bodyHash}:${ts}:${nonce}`)
      .digest("base64");
    if (expected !== headers["X-SIGNATURE"])
      return Response.json({ code: 1012, msg: "sign failed" });
    return Response.json(script(call, calls.length));
  }) as unknown as typeof fetch;
  return { calls, fetchImpl };
}

describe("PEXX client", () => {
  beforeEach(() => resetPexxTokenCache());

  it("gets a token, signs business calls and reuses the token", async () => {
    const pexx = fakePexx(() => ({
      code: 200,
      data: [{ merchantReferenceId: "LP-1", status: "PAID" }],
    }));
    const client = createPexxClient(config, { fetchImpl: pexx.fetchImpl });
    expect(await client.queryPayouts(["LP-1"])).toEqual([
      { merchantReferenceId: "LP-1", status: "PAID" },
    ]);
    await client.queryPayouts(["LP-1"]);
    expect(pexx.calls.map((c) => c.path)).toEqual([
      "/apis/v1/access-token",
      "/apis/v1/fiat-payout/query",
      "/apis/v1/fiat-payout/query",
    ]);
    expect(pexx.calls[1]!.headers["PexxApiKey"]).toBe("api-key");
  });

  it("gets a new token once when PEXX says it expired", async () => {
    const pexx = fakePexx((_c, n) =>
      n === 2 ? { code: 1009 } : { code: 200, data: { payoutId: "P1", status: "INIT" } },
    );
    const client = createPexxClient(config, { fetchImpl: pexx.fetchImpl });
    const result = await client.createPayout({
      merchantReferenceId: "LP-2",
      payoutAmount: "100.00",
      payoutCurrency: "PKR",
      deductionCurrency: "USDC",
      sender: { name: "A" },
      beneficiaryMethod: { name: "B" },
    });
    expect(result.payoutId).toBe("P1");
    expect(pexx.calls.filter((c) => c.path.endsWith("access-token"))).toHaveLength(2);
    const created = JSON.parse(pexx.calls.at(-1)!.body);
    expect(created).toMatchObject({
      merchantReferenceId: "LP-2",
      transactionType: "C2C",
      payoutCurrency: "PKR",
    });
  });

  it("turns PEXX business errors into PexxApiError with the code", async () => {
    const pexx = fakePexx(() => ({ code: 4000, msg: "insufficient" }));
    const client = createPexxClient(config, { fetchImpl: pexx.fetchImpl });
    const error = await client.exchangeRates(["PKR"]).catch((e) => e);
    expect(error).toBeInstanceOf(PexxApiError);
    expect(error.code).toBe(4000);
    expect(error.message).toMatch(/balance/);
  });

  it("reports an unreachable PEXX as a transport error (no code)", async () => {
    const client = createPexxClient(config, {
      fetchImpl: (async () => {
        throw new TypeError("network down");
      }) as unknown as typeof fetch,
    });
    const error = await client.checkAuth().catch((e) => e);
    expect(error).toBeInstanceOf(PexxApiError);
    expect(error.code).toBeNull();
  });
});
