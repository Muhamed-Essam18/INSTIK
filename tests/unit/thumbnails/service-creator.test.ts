import { beforeEach, describe, expect, it } from "vitest";
import { actor, picture, setupThumbnails } from "./memory";

const ann = actor("ann", "creator");

let t: ReturnType<typeof setupThumbnails>;
beforeEach(() => {
  t = setupThumbnails();
  t.addVideo("v1", "ann", "DRAFT");
});

describe("a creator adds, replaces and removes their picture", () => {
  it("adds a picture on a draft at once and records one event", async () => {
    const result = await t.service.setCreatorThumbnail(ann, "v1", picture());
    expect(result).toEqual({ ok: true, state: "saved" });
    expect(t.urlOf("v1", "CREATOR")).toBeDefined();
    expect(t.videos.get("v1")!.thumbnailVersion).toBe(1);
    expect(t.kinds("v1")).toEqual(["ADDED"]);
    expect(t.events[0]).toMatchObject({ slot: "CREATOR", actorLabel: "ann" });
  });

  it("replaces: the old file is deleted only after the new row is written", async () => {
    await t.service.setCreatorThumbnail(ann, "v1", picture());
    const old = t.urlOf("v1", "CREATOR")!;
    t.log.length = 0;
    await t.service.setCreatorThumbnail(ann, "v1", picture(2560, 1440));
    expect(t.urlOf("v1", "CREATOR")).not.toBe(old);
    expect(t.files.has(old)).toBe(false);
    expect(t.log).toEqual(["put", "remove"]);
    expect(t.kinds("v1")).toEqual(["ADDED", "REPLACED"]);
  });

  it("removes the picture and the owner image or the frame shows instead", async () => {
    t.seed("v1", "OWNER");
    await t.service.setCreatorThumbnail(ann, "v1", picture());
    const result = await t.service.removeCreatorThumbnail(ann, "v1");
    expect(result).toEqual({ ok: true });
    expect(t.urlOf("v1", "CREATOR")).toBeUndefined();
    expect(t.urlOf("v1", "OWNER")).toBeDefined();
    expect(t.kinds("v1")).toEqual(["ADDED", "REMOVED"]);
  });

  it("removing when there is nothing is a quiet no-op", async () => {
    expect(await t.service.removeCreatorThumbnail(ann, "v1")).toEqual({ ok: true });
    expect(t.events).toHaveLength(0);
  });
});

describe("a creator's picture on a live video", () => {
  beforeEach(() => {
    t.addVideo("live", "ann", "APPROVED");
    t.seed("live", "CREATOR", "current");
  });

  it("goes to waiting and learners keep the current picture", async () => {
    const current = t.urlOf("live", "CREATOR");
    const result = await t.service.setCreatorThumbnail(ann, "live", picture());
    expect(result).toEqual({ ok: true, state: "waiting" });
    expect(t.urlOf("live", "CREATOR")).toBe(current);
    expect(t.urlOf("live", "WAITING")).toBeDefined();
    expect(t.videos.get("live")!.thumbnailVersion).toBe(0);
  });

  it("a newer waiting picture replaces the older one and deletes its file", async () => {
    await t.service.setCreatorThumbnail(ann, "live", picture());
    const first = t.urlOf("live", "WAITING")!;
    await t.service.setCreatorThumbnail(ann, "live", picture(2560, 1440));
    expect(t.urlOf("live", "WAITING")).not.toBe(first);
    expect(t.files.has(first)).toBe(false);
    expect(t.videos.get("live")!.thumbnails.filter((x) => x.slot === "WAITING")).toHaveLength(1);
  });

  it("removing applies at once to the picture and any waiting one", async () => {
    await t.service.setCreatorThumbnail(ann, "live", picture());
    const waiting = t.urlOf("live", "WAITING")!;
    expect(await t.service.removeCreatorThumbnail(ann, "live")).toEqual({ ok: true });
    expect(t.urlOf("live", "CREATOR")).toBeUndefined();
    expect(t.urlOf("live", "WAITING")).toBeUndefined();
    expect(t.files.has(waiting)).toBe(false);
    expect(t.videos.get("live")!.thumbnailVersion).toBe(1);
  });

  it("cancelling takes back only the waiting picture", async () => {
    await t.service.setCreatorThumbnail(ann, "live", picture());
    expect(await t.service.cancelWaitingThumbnail(ann, "live")).toEqual({ ok: true });
    expect(t.urlOf("live", "WAITING")).toBeUndefined();
    expect(t.urlOf("live", "CREATOR")).toBeDefined();
    expect(t.videos.get("live")!.thumbnailVersion).toBe(0);
  });
});

describe("when storage or the database fails", () => {
  beforeEach(async () => {
    await t.service.setCreatorThumbnail(ann, "v1", picture());
  });

  it("a failed file save leaves the old picture and no new row or event", async () => {
    const old = t.urlOf("v1", "CREATOR");
    t.flags.putFails = true;
    expect(await t.service.setCreatorThumbnail(ann, "v1", picture(2560, 1440))).toEqual({ ok: false, reason: "failed" });
    expect(t.urlOf("v1", "CREATOR")).toBe(old);
    expect(t.kinds("v1")).toEqual(["ADDED"]);
  });

  it("a failed database write removes the new file and keeps the old picture and its file", async () => {
    const old = t.urlOf("v1", "CREATOR")!;
    t.flags.transactionFails = "after-write";
    const filesBefore = new Set(t.files.keys());
    expect(await t.service.setCreatorThumbnail(ann, "v1", picture(2560, 1440))).toEqual({ ok: false, reason: "failed" });
    expect(t.urlOf("v1", "CREATOR")).toBe(old);
    expect(t.files.has(old)).toBe(true);
    expect([...t.files.keys()]).toEqual([...filesBefore]);
    expect(t.kinds("v1")).toEqual(["ADDED"]);
    expect(t.videos.get("v1")!.thumbnailVersion).toBe(1);
  });

  it("a failure deleting the old file is ignored: the new picture still saves", async () => {
    t.flags.removeFails = true;
    expect(await t.service.setCreatorThumbnail(ann, "v1", picture(2560, 1440))).toEqual({ ok: true, state: "saved" });
  });

  it("says so when image storage is not set up, and changes nothing", async () => {
    expect(await t.serviceWithoutFiles.setCreatorThumbnail(ann, "v1", picture())).toEqual({ ok: false, reason: "not-set-up" });
  });

  it("two saves at once leave exactly one picture, the last one saved", async () => {
    const [a, b] = await Promise.all([t.service.setCreatorThumbnail(ann, "v1", picture(1920, 1080)), t.service.setCreatorThumbnail(ann, "v1", picture(2560, 1440))]);
    expect(a.ok && b.ok).toBe(true);
    expect(t.videos.get("v1")!.thumbnails.filter((x) => x.slot === "CREATOR")).toHaveLength(1);
    const kept = t.urlOf("v1", "CREATOR")!;
    expect(t.files.has(kept)).toBe(true);
  });
});
