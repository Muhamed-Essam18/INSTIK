import { beforeEach, describe, expect, it, vi } from "vitest";
import { recordingDb } from "../../helpers/recording-db";
import { creatorActor, learnerActor, owner } from "../../helpers/earnings-memory";
import { ForbiddenError } from "@/lib/roles/forbidden";
import { createPrivacyService, type PrivacyGateways, type PrivacyStore, type Subject } from "@/lib/privacy/service";

const holder = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock("@/lib/db", () => ({ db: () => holder.db }));

const learner = (over: Partial<Subject> = {}): Subject => ({ id: "lea", email: "lea@x.com", role: "LEARNER", deletedAt: null, subscription: null, creator: null, ...over });
const creator = (over: Partial<Subject> = {}): Subject => ({ id: "ann", email: "ann@x.com", role: "CREATOR", deletedAt: null, subscription: null, creator: { videosInReview: 0, unpaidCents: 0, muxAssetIds: ["asset1", "asset2"], blobUrls: ["https://x.public.blob.vercel-storage.com/host-photos/h/p.jpg", "https://x.public.blob.vercel-storage.com/video-thumbnails/v/t.jpg"] }, ...over });

function setup(subjects: Subject[], opts: { cancelFails?: boolean; muxFails?: boolean; blobFails?: boolean } = {}) {
  const calls: string[] = [];
  const records: Array<{ kind: string; role: string }> = [];
  const store: PrivacyStore = {
    search: async () => [],
    getAccount: async () => null,
    getSubject: async (id) => subjects.find((s) => s.id === id) ?? null,
    exportData: async () => ({}),
    deleteLearner: async (i) => void (calls.push(`deleteLearner:${i.userId}`), records.push({ kind: i.kind, role: i.role })),
    tombstoneCreator: async (i) => void (calls.push(`tombstone:${i.userId}`), records.push({ kind: i.kind, role: i.role })),
  };
  const gateways: PrivacyGateways = {
    cancelSubscription: async (id) => {
      calls.push(`cancel:${id}`);
      if (opts.cancelFails) throw new Error("stripe down");
    },
    deleteBlob: async (url) => {
      calls.push(`blob:${url.split("/").slice(-2).join("/")}`);
      if (opts.blobFails) throw new Error("blob down");
    },
    deleteVideoAsset: async (id) => {
      calls.push(`mux:${id}`);
      if (opts.muxFails) throw new Error("mux down");
    },
  };
  const service = createPrivacyService({ store, gateways, isOwnerEmail: (e) => e === "boss@x.com" });
  return { service, calls, records };
}
const self = (id: string, role: "learner" | "creator" = "learner") => ({ ...(role === "creator" ? creatorActor(id) : learnerActor), id });

describe("learner deletes their own account", () => {
  it("cancels the subscription first, then deletes, and records no identity", async () => {
    const t = setup([learner({ subscription: { stripeSubscriptionId: "sub_1", status: "ACTIVE" } })]);
    expect(await t.service.deleteAccount(self("lea"), { targetUserId: "lea", confirm: "delete" })).toEqual({ ok: true, muxCleanupFailed: 0, blobCleanupFailed: 0 });
    expect(t.calls).toEqual(["cancel:sub_1", "deleteLearner:lea"]);
    expect(t.records).toEqual([{ kind: "SELF", role: "LEARNER" }]);
  });

  it("stops with nothing changed when the subscription cannot be cancelled", async () => {
    const t = setup([learner({ subscription: { stripeSubscriptionId: "sub_1", status: "ACTIVE" } })], { cancelFails: true });
    expect(await t.service.deleteAccount(self("lea"), { targetUserId: "lea", confirm: "delete" })).toEqual({ ok: false, reason: "billing-unavailable" });
    expect(t.calls).toEqual(["cancel:sub_1"]);
  });

  it("does not try to cancel a subscription that already ended", async () => {
    const t = setup([learner({ subscription: { stripeSubscriptionId: "sub_1", status: "CANCELED" } })]);
    await t.service.deleteAccount(self("lea"), { targetUserId: "lea", confirm: "delete" });
    expect(t.calls).toEqual(["deleteLearner:lea"]);
  });

  it("needs the typed word", async () => {
    const t = setup([learner()]);
    expect(await t.service.deleteAccount(self("lea"), { targetUserId: "lea", confirm: "yes" })).toEqual({ ok: false, reason: "confirm-word" });
    expect(t.calls).toEqual([]);
  });

  it("never deletes someone else's account, and a creator cannot delete themselves here", async () => {
    const t = setup([learner(), creator()]);
    await expect(t.service.deleteAccount(self("other"), { targetUserId: "lea", confirm: "delete" })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(t.service.deleteAccount(null, { targetUserId: "lea", confirm: "delete" })).rejects.toBeInstanceOf(ForbiddenError);
    expect(await t.service.deleteAccount(self("ann", "creator"), { targetUserId: "ann", confirm: "delete" })).toEqual({ ok: false, reason: "creator-self" });
    expect(t.calls).toEqual([]);
  });

  it("an unknown or already-deleted account is not found", async () => {
    const t = setup([learner({ deletedAt: new Date() })]);
    expect(await t.service.deleteAccount(self("lea"), { targetUserId: "lea", confirm: "delete" })).toEqual({ ok: false, reason: "not-found" });
  });
});

describe("owner deletes accounts", () => {
  it("can delete a learner and records the actor kind", async () => {
    const t = setup([learner()]);
    expect(await t.service.deleteAccount(owner, { targetUserId: "lea", confirm: "delete" })).toMatchObject({ ok: true });
    expect(t.records).toEqual([{ kind: "OWNER", role: "LEARNER" }]);
  });

  it("deletes a creator as a tombstone, then deletes their Mux assets", async () => {
    const t = setup([creator()]);
    expect(await t.service.deleteAccount(owner, { targetUserId: "ann", confirm: "delete" })).toEqual({ ok: true, muxCleanupFailed: 0, blobCleanupFailed: 0 });
    expect(t.calls).toEqual(["tombstone:ann", "mux:asset1", "mux:asset2", "blob:h/p.jpg", "blob:v/t.jpg"]);
  });

  it("still succeeds when Mux cannot delete an asset, and says how many it missed", async () => {
    const t = setup([creator()], { muxFails: true });
    expect(await t.service.deleteAccount(owner, { targetUserId: "ann", confirm: "delete" })).toEqual({ ok: true, muxCleanupFailed: 2, blobCleanupFailed: 0 });
  });

  it("deletes the creator's photo and their videos' thumbnails from the image store, and still succeeds when one cannot be deleted", async () => {
    const t = setup([creator()], { blobFails: true });
    expect(await t.service.deleteAccount(owner, { targetUserId: "ann", confirm: "delete" })).toEqual({ ok: true, muxCleanupFailed: 0, blobCleanupFailed: 2 });
    expect(t.calls.filter((c) => c.startsWith("blob:"))).toHaveLength(2);
  });

  it("does not touch the image store for a learner", async () => {
    const t = setup([learner()]);
    await t.service.deleteAccount(owner, { targetUserId: "lea", confirm: "delete" });
    expect(t.calls.filter((c) => c.startsWith("blob:"))).toEqual([]);
  });

  it("asks for explicit confirmation when a creator has videos in review or an unpaid payout", async () => {
    const t = setup([creator({ creator: { videosInReview: 2, unpaidCents: 1500, muxAssetIds: [], blobUrls: [] } })]);
    expect(await t.service.deleteAccount(owner, { targetUserId: "ann", confirm: "delete" })).toEqual({ ok: false, reason: "needs-confirmation", warnings: ["videos-in-review", "unpaid-earnings"] });
    expect(t.calls).toEqual([]);
    expect(await t.service.deleteAccount(owner, { targetUserId: "ann", confirm: "delete", acknowledgeWarnings: true })).toMatchObject({ ok: true });
  });

  it("never deletes an owner account", async () => {
    const t = setup([learner({ id: "boss", email: "boss@x.com" })]);
    expect(await t.service.deleteAccount(owner, { targetUserId: "boss", confirm: "delete" })).toEqual({ ok: false, reason: "owner-account" });
  });

  it("only an owner may preview the warnings", async () => {
    const t = setup([creator()]);
    await expect(t.service.previewDeletion(creatorActor(), "ann")).rejects.toBeInstanceOf(ForbiddenError);
    expect(await t.service.previewDeletion(owner, "ann")).toMatchObject({ warnings: [] });
  });
});

// The real store against a recording stand-in for the database: which tables does a deletion write to?
const FORBIDDEN = ["creatorEarning", "payout", "countedView", "earningsMonth", "monthlyRevenue", "revenueLine", "revenueAdjustment", "revenueChange", "revenueSourceSwitch", "creatorPauseEvent", "languageLevelChange"];

describe("the store never writes earnings, payouts, counted views or closed months", () => {
  beforeEach(() => {
    const r = recordingDb({ "host.findUnique": { id: "host1" } });
    holder.db = r.db;
    (holder as unknown as { rec: typeof r }).rec = r;
  });

  it.each(["deleteLearner", "tombstoneCreator"] as const)("%s", async (method) => {
    const { prismaPrivacyStore } = await import("@/lib/privacy/store");
    await prismaPrivacyStore[method]({ userId: "u1", email: "a@x.com", kind: "OWNER", role: method === "deleteLearner" ? "LEARNER" : "CREATOR" });
    const { writes } = (holder as unknown as { rec: ReturnType<typeof recordingDb> }).rec;
    const touched = writes().map((w) => w.split(".")[0]);
    for (const model of FORBIDDEN) expect(touched).not.toContain(model);
    expect(writes()).toContain("deletionRecord.create");
  });

  it("deletes grant events only after switching on the transaction-local exception", async () => {
    const { prismaPrivacyStore } = await import("@/lib/privacy/store");
    await prismaPrivacyStore.deleteLearner({ userId: "u1", email: "a@x.com", kind: "SELF", role: "LEARNER" });
    const { calls } = (holder as unknown as { rec: ReturnType<typeof recordingDb> }).rec;
    const ops = calls.map((c) => c.op);
    expect(ops.indexOf("$executeRaw")).toBeGreaterThanOrEqual(0);
    expect(ops.indexOf("$executeRaw")).toBeLessThan(ops.indexOf("accessGrantEvent.deleteMany"));
    expect(String(calls.find((c) => c.op === "$executeRaw")?.args)).toContain("app.allow_grant_event_delete");
  });

  it("clears the Stripe customer link and never offers a way to delete the customer", async () => {
    const { prismaPrivacyStore } = await import("@/lib/privacy/store");
    await prismaPrivacyStore.deleteLearner({ userId: "u1", email: "a@x.com", kind: "SELF", role: "LEARNER" });
    const { calls } = (holder as unknown as { rec: ReturnType<typeof recordingDb> }).rec;
    expect(calls.find((c) => c.op === "user.update")?.args).toMatchObject({ data: { stripeCustomerId: null } });
    const source = (await import("node:fs")).readFileSync("src/lib/privacy/gateways.ts", "utf8") + (await import("node:fs")).readFileSync("src/lib/privacy/service.ts", "utf8");
    expect(source).not.toMatch(/customers\.(del|delete)/);
  });

  it("anonymises the creator's name in the two append-only histories with the narrow edit only, inside the allowing setting, and deletes their thumbnail rows", async () => {
    const { prismaPrivacyStore } = await import("@/lib/privacy/store");
    await prismaPrivacyStore.tombstoneCreator({ userId: "u1", email: "ann@x.com", kind: "OWNER", role: "CREATOR" });
    const { calls } = (holder as unknown as { rec: ReturnType<typeof recordingDb> }).rec;
    const ops = calls.map((c) => c.op);
    const setting = calls.findIndex((c) => c.op === "$executeRaw" && String(c.args).includes("app.allow_actor_anonymise"));
    expect(setting).toBeGreaterThanOrEqual(0);
    for (const model of ["videoStatusEvent", "thumbnailEvent"]) {
      const i = ops.indexOf(`${model}.updateMany`);
      expect(i).toBeGreaterThan(setting);
      expect(calls[i].args).toEqual({ where: { actorId: "u1" }, data: { actorLabel: "Former host" } });
      expect(ops).not.toContain(`${model}.deleteMany`);
      expect(ops).not.toContain(`${model}.delete`);
    }
    expect(ops).toContain("videoThumbnail.deleteMany");
  });

  it("the migration lets the history triggers allow exactly that edit and nothing wider", async () => {
    const sql = (await import("node:fs")).readFileSync("prisma/migrations/20261209100000_production_readiness/migration.sql", "utf8");
    expect(sql.match(/app.allow_actor_anonymise/g)!.length).toBeGreaterThanOrEqual(3);
    expect(sql).toContain("NEW.\"actorLabel\" = 'Former host'");
    expect(sql).toContain("(to_jsonb(NEW) - 'actorLabel') = (to_jsonb(OLD) - 'actorLabel')");
  });

  it("makes a creator a tombstone: placeholder email, no name, videos removed, deletedAt set", async () => {
    const { prismaPrivacyStore } = await import("@/lib/privacy/store");
    await prismaPrivacyStore.tombstoneCreator({ userId: "u1", email: "ann@x.com", kind: "OWNER", role: "CREATOR" });
    const { calls } = (holder as unknown as { rec: ReturnType<typeof recordingDb> }).rec;
    const update = calls.find((c) => c.op === "user.update")?.args as { data: Record<string, unknown> };
    expect(update.data).toMatchObject({ email: "deleted-u1@invalid.example", name: null, image: null });
    expect(update.data.deletedAt).toBeInstanceOf(Date);
    expect(calls.find((c) => c.op === "video.updateMany")?.args).toMatchObject({ data: { status: "REMOVED" } });
    expect(calls.map((c) => c.op)).not.toContain("user.delete");
  });
});
