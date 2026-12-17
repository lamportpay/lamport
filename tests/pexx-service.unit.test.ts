import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";

import { PexxApiError, type PexxClient, type PexxPayout } from "@/lib/pexx/client.server";
import {
  getSenderProfileView,
  processPexxWebhookEvent,
  reconcilePexxPayouts,
  requirePexxTestRoute,
  saveSenderProfile,
  senderFieldsNeeded,
  startPexxTestPayout,
  syncPexxPayout,
  type PexxDeps,
} from "@/lib/pexx/service.server";
import type { PexxPayoutRow, PexxStore } from "@/lib/pexx/store";

function memoryStore() {
  const payouts = new Map<string, PexxPayoutRow>();
  const events: { payoutId: string; kind: string; detail: Record<string, unknown> }[] = [];
  const profiles = new Map<string, { ciphertext: string; updated_at: string }>();
  const store: PexxStore = {
    async insertPayout(row) {
      const at = new Date().toISOString();
      const full = {
        ...row,
        created_at: at,
        updated_at: at,
        completed_at: null,
        last_synced_at: null,
      };
      payouts.set(row.id, full);
      return full;
    },
    async updatePayout(id, fromState, patch) {
      const row = payouts.get(id);
      if (!row || row.state !== fromState) return null;
      const next = { ...row, ...patch };
      payouts.set(id, next);
      return next;
    },
    async touchSynced() {},
    async getPayout(id) {
      return payouts.get(id) ?? null;
    },
    async getPayoutByReference(ref) {
      return [...payouts.values()].find((p) => p.merchant_reference_id === ref) ?? null;
    },
    async listPayoutsForUser(userId) {
      return [...payouts.values()].filter((p) => p.user_id === userId);
    },
    async listOpenPayouts() {
      return [...payouts.values()].filter((p) =>
        ["creating", "processing", "unknown"].includes(p.state),
      );
    },
    async addEvent(payoutId, kind, detail) {
      events.push({ payoutId, kind, detail });
    },
    async claimWebhookEvent() {
      return "new";
    },
    async finishWebhookEvent() {},
    async getSenderProfile(userId) {
      return profiles.get(userId) ?? null;
    },
    async saveSenderProfile(userId, ciphertext) {
      profiles.set(userId, { ciphertext, updated_at: new Date().toISOString() });
    },
  };
  return { store, payouts, events, profiles };
}

function fakeClient(
  over: Partial<{ create: () => Promise<PexxPayout>; query: () => Promise<PexxPayout[]> }> = {},
) {
  const created: unknown[] = [];
  const client = {
    checkAuth: async () => ({ ok: true as const }),
    createPayout: async (input: unknown) => {
      created.push(input);
      return over.create
        ? over.create()
        : { payoutId: "P1", status: "INIT", deductionAmount: 3.6, rate: "278.5" };
    },
    queryPayouts: async () => (over.query ? over.query() : []),
    exchangeRates: async () => [{ sourceCurrency: "USD", targetCurrency: "PKR", rate: "278.5" }],
  } as unknown as PexxClient;
  return { client, created };
}

const sender = {
  firstName: "Ali",
  lastName: "Khan",
  email: "ali@example.com",
  phone: "+923001234567",
  phoneCountryCode: "+92",
};
const bank = { name: "Sara Ali", accountNumber: "PK36SCBL0000001123456702", bankCode: "SCBL" };

function setup(client: PexxClient | null = fakeClient().client) {
  const mem = memoryStore();
  const deps: PexxDeps = {
    store: mem.store,
    client,
    mode: "test",
    pexxEnabled: true,
    pexxCurrencies: ["PKR", "INR"],
    deductionCurrency: "USDC",
    profileKey: randomBytes(32),
  };
  return { ...mem, deps };
}

const payout = { country: "PK", payoutCurrency: "PKR", payoutAmount: "1000", beneficiary: bank };

describe("PEXX service guards", () => {
  it("refuses LIVE MODE and a switched-off PEXX", () => {
    expect(() => requirePexxTestRoute({ mode: "live", pexxEnabled: true })).toThrow(
      /TEST MODE only/,
    );
    expect(() => requirePexxTestRoute({ mode: "test", pexxEnabled: false })).toThrow(
      /switched off/,
    );
  });

  it("refuses a payout in LIVE MODE even if called directly", async () => {
    const { deps } = setup();
    await expect(
      startPexxTestPayout("u1", payout, { ...deps, mode: "live" }),
    ).rejects.toMatchObject({
      code: "pexx_test_only",
    });
  });

  it("refuses a country that routes to Stables", async () => {
    const { deps } = setup();
    await expect(
      startPexxTestPayout("u1", { ...payout, country: "NG", payoutCurrency: "NGN" }, deps),
    ).rejects.toMatchObject({ code: "pexx_not_routed" });
  });
});

describe("saved sender details", () => {
  it("are stored encrypted, merged on update and shown with the ID masked", async () => {
    const { deps, profiles } = setup();
    await saveSenderProfile("u1", sender, deps);
    const view = await saveSenderProfile("u1", { idValue: "AB1234567" }, deps);
    expect(profiles.get("u1")!.ciphertext).not.toContain("Ali");
    expect(view.profile.firstName).toBe("Ali");
    expect(view.idValueLast4).toBe("4567");
    expect(JSON.stringify(await getSenderProfileView("u1", deps))).not.toContain("AB1234567");
  });

  it("tell the form which fields a currency still needs", async () => {
    const { deps } = setup();
    await saveSenderProfile("u1", sender, deps);
    expect((await senderFieldsNeeded("u1", "PKR", deps)).missing).toEqual([]);
    expect((await senderFieldsNeeded("u1", "INR", deps)).missing).toContain("dateOfBirth");
  });

  it("are refused when the encryption key is missing", async () => {
    const { deps } = setup();
    await expect(
      saveSenderProfile("u1", sender, { ...deps, profileKey: null }),
    ).rejects.toMatchObject({
      code: "sender_profile_key_missing",
    });
  });
});

describe("sandbox payouts", () => {
  it("asks for missing sender details before sending anything", async () => {
    const fake = fakeClient();
    const { deps } = setup(fake.client);
    const error = await startPexxTestPayout("u1", payout, deps).catch((e) => e);
    expect(error.code).toBe("sender_details_missing");
    expect(fake.created).toHaveLength(0);
  });

  it("sends the payout with a stable reference and records simulated funding", async () => {
    const fake = fakeClient();
    const { deps, payouts } = setup(fake.client);
    await saveSenderProfile("u1", sender, deps);
    const view = await startPexxTestPayout("u1", payout, deps);
    expect(view.state).toBe("processing");
    expect(view.reference).toBe(`LP-${view.id}`);
    expect(view.fundingStatus).toBe("simulated");
    expect(view.deductionAmount).toBe("3.6");
    expect(view.beneficiaryLast4).toBe("6702");
    const row = payouts.get(view.id)!;
    expect(JSON.stringify(row)).not.toContain("PK36SCBL0000001123456702");
    expect(fake.created[0]).toMatchObject({
      merchantReferenceId: view.reference,
      deductionCurrency: "USDC",
      sender: { name: "Ali Khan", accountType: "PERSONAL" },
      beneficiaryMethod: { accountType: "PERSONAL", bankCode: "SCBL" },
    });
  });

  it("marks a PEXX refusal as failed and a lost answer as unknown", async () => {
    const refused = setup(
      fakeClient({ create: () => Promise.reject(new PexxApiError("low", 4000, 200)) }).client,
    );
    await saveSenderProfile("u1", sender, refused.deps);
    expect((await startPexxTestPayout("u1", payout, refused.deps)).state).toBe("create_failed");

    const lost = setup(
      fakeClient({ create: () => Promise.reject(new PexxApiError("timeout", null, null)) }).client,
    );
    await saveSenderProfile("u1", sender, lost.deps);
    expect((await startPexxTestPayout("u1", payout, lost.deps)).state).toBe("unknown");
  });
});

describe("status from PEXX's query (webhooks only hint)", () => {
  async function sent(query: () => Promise<PexxPayout[]>) {
    const ctx = setup(fakeClient({ query }).client);
    await saveSenderProfile("u1", sender, ctx.deps);
    const view = await startPexxTestPayout("u1", payout, ctx.deps);
    return { ...ctx, row: ctx.payouts.get(view.id)! };
  }

  it("moves to paid only when the query says so", async () => {
    let status = "SENDING";
    const ctx = await sent(async () => [{ merchantReferenceId: "x", status }]);
    const hint = {
      id: "evt1",
      type: "payout.updated",
      data: { merchantReferenceId: ctx.row.merchant_reference_id, status: "PAID" },
    };
    expect(await processPexxWebhookEvent(hint, ctx.deps)).toBe("synced");
    expect(ctx.payouts.get(ctx.row.id)!.state).toBe("processing");
    status = "PAID";
    await processPexxWebhookEvent(hint, ctx.deps);
    const paid = ctx.payouts.get(ctx.row.id)!;
    expect(paid.state).toBe("paid");
    expect(paid.completed_at).not.toBeNull();
    status = "REVERSED";
    expect((await syncPexxPayout(paid, ctx.deps)).state).toBe("reversed");
  });

  it("ignores other event types and unknown references", async () => {
    const ctx = await sent(async () => []);
    expect(await processPexxWebhookEvent({ id: "e", type: "other", data: {} }, ctx.deps)).toBe(
      "ignored_type",
    );
    expect(
      await processPexxWebhookEvent(
        { id: "e", type: "payout.updated", data: { merchantReferenceId: "LP-x" } },
        ctx.deps,
      ),
    ).toBe("unknown_reference");
  });

  it("settles an unknown create that PEXX never received as failed (reconcile)", async () => {
    const ctx = setup(
      fakeClient({
        create: () => Promise.reject(new PexxApiError("timeout", null, null)),
        query: async () => [],
      }).client,
    );
    await saveSenderProfile("u1", sender, ctx.deps);
    await startPexxTestPayout("u1", payout, ctx.deps);
    expect(await reconcilePexxPayouts(ctx.deps)).toEqual({ checked: 1, moved: 1, errors: 0 });
    expect([...ctx.payouts.values()][0]!.state).toBe("create_failed");
  });
});
