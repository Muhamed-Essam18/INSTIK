import { describe, expect, it, vi } from "vitest";
import { applyEvent, type SyncDeps } from "@/lib/billing/sync";
import { eventFixture, subscriptionFixture } from "../../helpers/stripe-fixtures";
import { recordingDb } from "../../helpers/recording-db";

// After an account is deleted its link to the Stripe customer is gone. A late Stripe event for that customer (the cancellation we
// just made, an invoice) must be recorded as unmatched and must create no user, no subscription and no access.

function world() {
  const calls: string[] = [];
  const deps: SyncDeps = {
    now: () => new Date(),
    stripe: { retrieveSubscription: async () => subscriptionFixture({ customer: "cus_gone", metadata: { userId: "user-deleted" } }) },
    store: {
      findUserIdByCustomer: async () => null,
      userExists: async () => false,
      linkCustomer: async () => void calls.push("link"),
      getByUserId: async () => null,
      insert: async () => (calls.push("insert"), true),
      replaceIf: async () => (calls.push("replace"), true),
    },
  };
  return { deps, calls };
}

describe("a late event for a deleted account's Stripe customer", () => {
  it("is unmatched and creates nothing", async () => {
    const w = world();
    const result = await applyEvent(eventFixture("customer.subscription.deleted", subscriptionFixture({ customer: "cus_gone", metadata: { userId: "user-deleted" } })), w.deps);
    expect(result.outcome).toBe("UNMATCHED");
    expect(w.calls).toEqual([]);
  });
});

const holder = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock("@/lib/db", () => ({ db: () => holder.db }));

describe("the store's idea of an existing learner", () => {
  it("does not count a deleted account (a creator tombstone keeps its row)", async () => {
    const r = recordingDb({ "user.count": 0 });
    holder.db = r.db;
    const { syncStore } = await import("@/lib/billing/store");
    expect(await syncStore.userExists("tombstone")).toBe(false);
    expect(r.calls.find((c) => c.op === "user.count")?.args).toEqual({ where: { id: "tombstone", deletedAt: null } });
  });
});
