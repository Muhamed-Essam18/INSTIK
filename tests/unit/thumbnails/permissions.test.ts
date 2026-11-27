import { beforeEach, describe, expect, it } from "vitest";
import { actor, picture, setupThumbnails } from "./memory";

// Constitution XI: a creator reaches only their own videos' pictures; owner functions are for owners alone.

const ann = actor("ann", "creator");
const ben = actor("ben", "creator");
const boss = actor("boss", "owner");
const learner = actor("lee", "learner");

let t: ReturnType<typeof setupThumbnails>;
beforeEach(() => {
  t = setupThumbnails();
  t.addVideo("ann-live", "ann", "APPROVED");
  t.seed("ann-live", "CREATOR");
  t.seed("ann-live", "WAITING");
  t.addVideo("ann-review", "ann", "IN_REVIEW");
});

const snapshot = () => JSON.stringify([[...t.videos.values()], t.events, [...t.files.keys()]]);

describe("creator actions", () => {
  const calls = (who: Parameters<typeof t.service.setCreatorThumbnail>[0], id: string) => [
    () => t.service.setCreatorThumbnail(who, id, picture()),
    () => t.service.removeCreatorThumbnail(who, id),
    () => t.service.cancelWaitingThumbnail(who, id),
  ];

  it("answer not-found for another creator's video, change nothing, and say the same as for a missing video", async () => {
    const before = snapshot();
    for (const id of ["ann-live", "ann-review"]) {
      for (const call of calls(ben, id)) expect(await call()).toEqual({ ok: false, reason: "not-found" });
    }
    for (const call of calls(ben, "no-such-video")) expect(await call()).toEqual({ ok: false, reason: "not-found" });
    expect(snapshot()).toBe(before);
  });

  it("answer not-found for a soft-deleted video", async () => {
    t.videos.get("ann-review")!.deletedAt = new Date();
    for (const call of calls(ann, "ann-review")) expect(await call()).toEqual({ ok: false, reason: "not-found" });
  });

  it("refuse a learner and nobody", async () => {
    const before = snapshot();
    for (const who of [learner, null, undefined]) {
      for (const call of calls(who, "ann-live")) expect(await call()).toEqual({ ok: false, reason: "not-allowed" });
    }
    expect(snapshot()).toBe(before);
  });

  it("refuse a paused creator", async () => {
    for (const call of calls(actor("ann", "creator", { paused: true }), "ann-live")) expect(await call()).toEqual({ ok: false, reason: "not-allowed" });
  });

  it("refuse an owner who is not a creator", async () => {
    for (const call of calls(boss, "ann-live")) expect(await call()).toEqual({ ok: false, reason: "not-allowed" });
  });
});

describe("owner actions", () => {
  const calls = (who: Parameters<typeof t.service.setOwnerThumbnail>[0]) => [
    () => t.service.setOwnerThumbnail(who, "ann-review", picture()),
    () => t.service.removeOwnerThumbnail(who, "ann-review"),
    () => t.service.setFrameMoment(who, "ann-review", 10),
    () => t.service.approveWaitingThumbnail(who, "ann-live"),
    () => t.service.declineWaitingThumbnail(who, "ann-live", "Too much text."),
    () => t.service.listWaiting(who),
  ];

  it("refuse a creator, a learner and nobody, and change nothing", async () => {
    const before = snapshot();
    for (const who of [ann, learner, null, undefined]) {
      for (const call of calls(who)) {
        const result = await call();
        expect(Array.isArray(result) ? result : result).toSatisfy((r: unknown) => r === null || (r as { ok?: boolean }).ok === false);
      }
    }
    expect(snapshot()).toBe(before);
  });

  it("let an owner through", async () => {
    expect(await t.service.setFrameMoment(boss, "ann-review", 10)).toEqual({ ok: true, seconds: 10 });
    expect(await t.service.listWaiting(boss)).toHaveLength(1);
  });
});

describe("history", () => {
  it("is for the owner of the video or an owner, and nobody else", async () => {
    await t.service.setFrameMoment(boss, "ann-review", 10);
    expect(await t.service.history(ann, "ann-review")).toHaveLength(1);
    expect(await t.service.history(boss, "ann-review")).toHaveLength(1);
    expect(await t.service.history(ben, "ann-review")).toBeNull();
    expect(await t.service.history(learner, "ann-review")).toBeNull();
    expect(await t.service.history(null, "ann-review")).toBeNull();
  });
});
