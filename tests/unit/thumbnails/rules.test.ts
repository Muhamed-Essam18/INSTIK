import { describe, expect, it } from "vitest";
import { checkMoment, checkThumbnailImage, defaultMoment, effectiveMoment, MAX_BYTES, resolveThumbnail } from "@/lib/thumbnails/rules";
import { jpeg, png, webpLossy } from "./images";

describe("checkThumbnailImage", () => {
  it("refuses an empty file", () => {
    expect(checkThumbnailImage(new Uint8Array(0))).toMatchObject({ ok: false, reason: "empty" });
  });

  it("refuses a file over 2 MB before anything else", () => {
    expect(checkThumbnailImage(jpeg(1920, 1080, MAX_BYTES))).toMatchObject({ ok: false, reason: "size" });
  });

  it("judges the real bytes, not the name: text is refused as the wrong type", () => {
    const text = new TextEncoder().encode("this is not a picture, whatever it is called.jpg");
    expect(checkThumbnailImage(text)).toMatchObject({ ok: false, reason: "type" });
  });

  it("refuses a picture whose header cannot be read", () => {
    expect(checkThumbnailImage(jpeg(1920, 1080).slice(0, 12))).toMatchObject({ ok: false, reason: "unreadable" });
  });

  it("refuses small pictures at the edges", () => {
    expect(checkThumbnailImage(jpeg(1279, 720))).toMatchObject({ ok: false, reason: "small" });
    expect(checkThumbnailImage(jpeg(1280, 719))).toMatchObject({ ok: false, reason: "small" });
  });

  it("refuses a wrong ratio but accepts one inside 1%", () => {
    expect(checkThumbnailImage(jpeg(1920, 1000))).toMatchObject({ ok: false, reason: "ratio" });
    expect(checkThumbnailImage(jpeg(1920, 1089)).ok).toBe(true);
  });

  it("accepts the lower bound and a normal picture, with type and size details", () => {
    expect(checkThumbnailImage(jpeg(1280, 720))).toMatchObject({ ok: true, ext: "jpg", contentType: "image/jpeg", width: 1280, height: 720 });
    expect(checkThumbnailImage(png(1920, 1080))).toMatchObject({ ok: true, ext: "png" });
    expect(checkThumbnailImage(webpLossy(1920, 1080))).toMatchObject({ ok: true, ext: "webp" });
  });

  it("uses kind plain messages", () => {
    const refused = checkThumbnailImage(jpeg(1000, 562));
    expect(refused).toMatchObject({ ok: false, message: "That picture is too small. It needs to be at least 1280 by 720 pixels." });
  });
});

describe("defaultMoment", () => {
  it.each([
    [1, 0],
    [2, 1],
    [8, 2],
    [60, 15],
    [1800, 450],
  ])("for a %i second video is %i", (duration, expected) => {
    expect(defaultMoment(duration)).toBe(expected);
  });
});

describe("checkMoment and effectiveMoment", () => {
  it("accepts whole seconds from 0 to the length", () => {
    expect(checkMoment(0, 60)).toEqual({ ok: true, seconds: 0 });
    expect(checkMoment(60, 60)).toEqual({ ok: true, seconds: 60 });
  });
  it("refuses one over, a decimal and a non-number", () => {
    expect(checkMoment(61, 60)).toMatchObject({ ok: false, message: "Pick a moment inside the video (0 to 60 seconds)." });
    expect(checkMoment(1.5, 60).ok).toBe(false);
    expect(checkMoment("5", 60).ok).toBe(false);
    expect(checkMoment(-1, 60).ok).toBe(false);
  });
  it("falls back to the default when the moment is missing or outside the length", () => {
    expect(effectiveMoment(null, 60)).toBe(15);
    expect(effectiveMoment(12, 60)).toBe(12);
    expect(effectiveMoment(90, 60)).toBe(15);
  });
});

describe("resolveThumbnail", () => {
  const creator = { url: "https://blob/c.jpg" };
  const owner = { url: "https://blob/o.jpg" };
  const frame = { src: "/api/thumbnails/v1/frame?t=1&v=0" };

  it.each([
    [creator, owner, frame, "creator"],
    [creator, owner, null, "creator"],
    [creator, null, frame, "creator"],
    [creator, null, null, "creator"],
    [null, owner, frame, "owner"],
    [null, owner, null, "owner"],
    [null, null, frame, "frame"],
    [null, null, null, "none"],
  ])("creator=%j owner=%j frame=%j gives %s", (c, o, f, kind) => {
    expect(resolveThumbnail({ creator: c, owner: o, frame: f }).kind).toBe(kind);
  });

  it("returns the address of the chosen picture", () => {
    expect(resolveThumbnail({ creator, owner, frame })).toEqual({ kind: "creator", src: creator.url });
  });
});
