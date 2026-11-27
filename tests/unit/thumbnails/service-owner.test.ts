import { beforeEach, describe, expect, it } from "vitest";
import { actor, picture, setupThumbnails } from "./memory";

const ann = actor("ann", "creator");
const boss = actor("boss", "owner", { name: "Mohamed" });

let t: ReturnType<typeof setupThumbnails>;
beforeEach(() => {
  t = setupThumbnails();
  t.addVideo("rev", "ann", "IN_REVIEW");
});

describe("the owner's picture", () => {
  it("is added to a video in review, with an event, and removed again", async () => {
    expect(await t.service.setOwnerThumbnail(boss, "rev", picture())).toEqual({ ok: true });
    expect(t.urlOf("rev", "OWNER")).toBeDefined();
    expect(await t.service.removeOwnerThumbnail(boss, "rev")).toEqual({ ok: true });
    expect(t.urlOf("rev", "OWNER")).toBeUndefined();
    expect(t.kinds("rev")).toEqual(["ADDED", "REMOVED"]);
    expect(t.events[0].actorLabel).toBe("Mohamed");
  });

  it("works for a video in Changes requested, and is refused for any other status", async () => {
    t.addVideo("chg", "ann", "CHANGES_REQUESTED");
    expect(await t.service.setOwnerThumbnail(boss, "chg", picture())).toEqual({ ok: true });
    for (const status of ["DRAFT", "APPROVED", "REJECTED"] as const) {
      t.addVideo(`s-${status}`, "ann", status);
      expect(await t.service.setOwnerThumbnail(boss, `s-${status}`, picture())).toEqual({ ok: false, reason: "not-in-review" });
    }
  });

  it("sits behind the creator's picture and shows once that is removed", async () => {
    await t.service.setOwnerThumbnail(boss, "rev", picture());
    await t.service.setCreatorThumbnail(ann, "rev", picture());
    expect(t.urlOf("rev", "CREATOR")).toBeDefined();
    expect(t.urlOf("rev", "OWNER")).toBeDefined();
    await t.service.removeCreatorThumbnail(ann, "rev");
    expect(t.urlOf("rev", "OWNER")).toBeDefined();
  });
});

describe("the frame moment", () => {
  it("accepts a moment inside the video and writes an event and a new version", async () => {
    expect(await t.service.setFrameMoment(boss, "rev", 12)).toEqual({ ok: true, seconds: 12 });
    expect(t.videos.get("rev")).toMatchObject({ thumbnailMoment: 12, thumbnailVersion: 1 });
    expect(t.events[0]).toMatchObject({ kind: "MOMENT_SET", momentSeconds: 12, slot: null });
  });

  it("refuses a moment outside the video, or not whole, with the kind message", async () => {
    expect(await t.service.setFrameMoment(boss, "rev", 121)).toEqual({ ok: false, reason: "invalid", message: "Pick a moment inside the video (0 to 120 seconds)." });
    expect((await t.service.setFrameMoment(boss, "rev", 1.5)).ok).toBe(false);
    expect((await t.service.setFrameMoment(boss, "rev", -1)).ok).toBe(false);
    expect(t.events).toHaveLength(0);
  });

  it("accepts the two ends of the video", async () => {
    expect((await t.service.setFrameMoment(boss, "rev", 0)).ok).toBe(true);
    expect((await t.service.setFrameMoment(boss, "rev", 120)).ok).toBe(true);
  });

  it("clears back to the default with null", async () => {
    await t.service.setFrameMoment(boss, "rev", 12);
    expect(await t.service.setFrameMoment(boss, "rev", null)).toEqual({ ok: true, seconds: null });
    expect(t.videos.get("rev")!.thumbnailMoment).toBeNull();
    expect(t.events[1]).toMatchObject({ kind: "MOMENT_SET", momentSeconds: null });
  });

  it("is not ready for a video with no length yet", async () => {
    t.addVideo("new", "ann", "PROCESSING", { durationSeconds: null });
    expect(await t.service.setFrameMoment(boss, "new", 5)).toEqual({ ok: false, reason: "not-ready" });
    expect((await t.service.setFrameMoment(boss, "new", null)).ok).toBe(true);
  });
});

describe("a waiting picture on a live video", () => {
  beforeEach(async () => {
    t.addVideo("live", "ann", "APPROVED");
    t.seed("live", "CREATOR", "current");
    await t.service.setCreatorThumbnail(ann, "live", picture());
  });

  it("approving replaces the creator's picture, deletes the old file and writes one event", async () => {
    const old = t.urlOf("live", "CREATOR")!;
    const waiting = t.urlOf("live", "WAITING")!;
    expect(await t.service.approveWaitingThumbnail(boss, "live")).toEqual({ ok: true });
    expect(t.urlOf("live", "CREATOR")).toBe(waiting);
    expect(t.urlOf("live", "WAITING")).toBeUndefined();
    expect(t.files.has(old)).toBe(false);
    expect(t.files.has(waiting)).toBe(true);
    expect(t.videos.get("live")!.thumbnailVersion).toBe(1);
    expect(t.kinds("live")).toEqual(["ADDED", "APPROVED"]);
  });

  it("declining needs a note", async () => {
    for (const note of ["", "   "]) {
      expect(await t.service.declineWaitingThumbnail(boss, "live", note)).toMatchObject({ ok: false, reason: "invalid" });
    }
    expect(await t.service.declineWaitingThumbnail(boss, "live", "x".repeat(501))).toMatchObject({ ok: false, reason: "invalid" });
    expect(t.urlOf("live", "WAITING")).toBeDefined();
  });

  it("declining with a note deletes the waiting picture and its file, keeps the current one, and keeps the note", async () => {
    const waiting = t.urlOf("live", "WAITING")!;
    const current = t.urlOf("live", "CREATOR");
    expect(await t.service.declineWaitingThumbnail(boss, "live", "  There is too much text on it.  ")).toEqual({ ok: true });
    expect(t.urlOf("live", "WAITING")).toBeUndefined();
    expect(t.files.has(waiting)).toBe(false);
    expect(t.urlOf("live", "CREATOR")).toBe(current);
    expect(t.events.at(-1)).toMatchObject({ kind: "DECLINED", note: "There is too much text on it." });
    expect(t.videos.get("live")!.thumbnailVersion).toBe(0);
  });

  it("approving or declining with nothing waiting is not-found", async () => {
    await t.service.approveWaitingThumbnail(boss, "live");
    expect(await t.service.approveWaitingThumbnail(boss, "live")).toEqual({ ok: false, reason: "not-found" });
    expect(await t.service.declineWaitingThumbnail(boss, "live", "Nope")).toEqual({ ok: false, reason: "not-found" });
  });

  it("lists live videos with a waiting picture for the owner, and a database failure changes nothing", async () => {
    expect(await t.service.listWaiting(boss)).toMatchObject([{ videoId: "live" }]);
    t.flags.transactionFails = "after-write";
    const before = JSON.stringify([...t.videos.values()]);
    expect(await t.service.approveWaitingThumbnail(boss, "live")).toEqual({ ok: false, reason: "failed" });
    expect(JSON.stringify([...t.videos.values()])).toBe(before);
  });
});
