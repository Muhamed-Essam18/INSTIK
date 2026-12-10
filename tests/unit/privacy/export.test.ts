import { describe, expect, it, vi } from "vitest";
import { recordingDb } from "../../helpers/recording-db";
import { creatorActor, learnerActor, owner } from "../../helpers/earnings-memory";
import { ForbiddenError } from "@/lib/roles/forbidden";
import { createPrivacyService, type PrivacyStore } from "@/lib/privacy/service";

const holder = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock("@/lib/db", () => ({ db: () => holder.db }));

const userRow = {
  id: "lea", name: "Lea", email: "lea@x.com", createdAt: new Date("2026-01-01"), timeZone: "Europe/Warsaw", remindersOn: false, hourSound: true, rhythmRange: "3m", role: "LEARNER",
  languages: [{ languageCode: "arz", level: 3, minutesPerDay: 20, createdAt: new Date("2026-01-02"), preference: { layers: { script: true } } }],
  answers: [{ languageCode: "arz", videoSlug: "a", answer: "MOSTLY" }],
  watchSessions: [{ languageCode: "arz", videoSlug: "a", day: new Date("2026-02-01"), seconds: 600 }],
  manualTimes: [{ languageCode: "arz", day: new Date("2026-02-02"), minutes: 30 }],
  videoProgress: [{ languageCode: "arz", videoSlug: "a", positionSeconds: 90, watched: false }],
  subscription: { status: "ACTIVE", plan: "MONTHLY", currentPeriodEnd: new Date("2026-03-01"), cancelAtPeriodEnd: false },
  host: null,
};

describe("data export", () => {
  it("contains the learner's own data and Subscription facts, and no payment records or card data", async () => {
    const r = recordingDb({ "user.findUnique": userRow, "waitlistEntry.findMany": [{ languageCode: "fr", createdAt: new Date("2026-02-03") }] });
    holder.db = r.db;
    const { prismaPrivacyStore } = await import("@/lib/privacy/store");
    const data = (await prismaPrivacyStore.exportData("lea")) as Record<string, unknown>;
    expect(Object.keys(data)).toEqual(expect.arrayContaining(["account", "languages", "watching", "addedTime", "progress", "answers", "waitlist", "subscription"]));
    expect(data.subscription).toEqual(userRow.subscription);
    const json = JSON.stringify(data);
    for (const word of ["card", "invoice", "stripeCustomerId", "stripeSubscriptionId", "payout", "earning", "countedView"]) expect(json.toLowerCase()).not.toContain(word.toLowerCase());
  });

  it("reads only this account: every query is scoped to the one user", async () => {
    const r = recordingDb({ "user.findUnique": userRow });
    holder.db = r.db;
    const { prismaPrivacyStore } = await import("@/lib/privacy/store");
    await prismaPrivacyStore.exportData("lea");
    const user = r.calls.find((c) => c.op === "user.findUnique")!.args as { where: { id: string } };
    expect(user.where).toEqual({ id: "lea" });
    expect(r.calls.filter((c) => c.op.endsWith("findMany")).every((c) => c.op === "waitlistEntry.findMany")).toBe(true);
    expect(r.writes()).toEqual([]);
  });

  it("a user with no data still exports", async () => {
    const store: PrivacyStore = {
      search: async () => [],
    getAccount: async () => null,
    getSubject: async () => ({ id: "new", email: "n@x.com", role: "LEARNER", deletedAt: null, subscription: null, creator: null }),
      exportData: async () => ({ account: { email: "n@x.com" }, languages: [] }),
      deleteLearner: async () => {},
      tombstoneCreator: async () => {},
    };
    const s = createPrivacyService({ store, gateways: { cancelSubscription: async () => {}, deleteVideoAsset: async () => {}, deleteBlob: async () => {} }, isOwnerEmail: () => false });
    expect(await s.exportData({ ...learnerActor, id: "new" }, "new")).toEqual({ account: { email: "n@x.com" }, languages: [] });
  });

  it("only the person or an owner may export; nobody else", async () => {
    const store: PrivacyStore = { search: async () => [], getAccount: async () => null, getSubject: async () => ({ id: "lea", email: "l@x.com", role: "LEARNER", deletedAt: null, subscription: null, creator: null }), exportData: async () => ({ ok: 1 }), deleteLearner: async () => {}, tombstoneCreator: async () => {} };
    const s = createPrivacyService({ store, gateways: { cancelSubscription: async () => {}, deleteVideoAsset: async () => {}, deleteBlob: async () => {} }, isOwnerEmail: () => false });
    await expect(s.exportData(creatorActor("ann"), "lea")).rejects.toBeInstanceOf(ForbiddenError);
    await expect(s.exportData(null, "lea")).rejects.toBeInstanceOf(ForbiddenError);
    expect(await s.exportData({ ...learnerActor, id: "lea" }, "lea")).toEqual({ ok: 1 });
    expect(await s.exportData(owner, "lea")).toEqual({ ok: 1 });
  });
});
