import { beforeEach, describe, expect, it } from "vitest";
import { MAX_BYTES } from "@/lib/thumbnails/rules";
import { jpeg, png } from "./images";
import { actor, picture, setupThumbnails } from "./memory";

// The server never trusts the browser: both the creator and the owner action run the six image checks on the received bytes, before any
// storage call, and a refusal leaves the old picture, rows and files exactly as they were.

const ann = actor("ann", "creator");
const boss = actor("boss", "owner");

const cases: [string, () => Uint8Array, string][] = [
  ["empty", () => new Uint8Array(0), "That file is empty. Please choose a picture."],
  ["size", () => jpeg(1920, 1080, MAX_BYTES), "That picture is over 2 MB. Please choose a smaller one."],
  ["type", () => new TextEncoder().encode("not a picture at all, even if it is called a.jpg"), "Please choose a JPEG, PNG or WebP picture."],
  ["unreadable", () => jpeg(1920, 1080).slice(0, 12), "We couldn't read that picture. Please try another file."],
  ["small", () => png(1000, 562), "That picture is too small. It needs to be at least 1280 by 720 pixels."],
  ["ratio", () => jpeg(1920, 1000), "That picture isn't 16:9. Please use a widescreen picture, like 1920 by 1080."],
];

let t: ReturnType<typeof setupThumbnails>;
beforeEach(async () => {
  t = setupThumbnails();
  t.addVideo("v1", "ann", "IN_REVIEW");
  await t.service.setCreatorThumbnail(ann, "v1", picture());
  await t.service.setOwnerThumbnail(boss, "v1", picture());
  t.log.length = 0;
});

describe.each(cases)("a %s picture", (_name, bytes, message) => {
  it("is refused by the creator action before any storage call, and nothing changes", async () => {
    const before = JSON.stringify([[...t.videos.values()], t.events, [...t.files.keys()]]);
    expect(await t.service.setCreatorThumbnail(ann, "v1", bytes())).toEqual({ ok: false, reason: "invalid", message });
    expect(t.log).toEqual([]);
    expect(JSON.stringify([[...t.videos.values()], t.events, [...t.files.keys()]])).toBe(before);
  });

  it("is refused by the owner action the same way", async () => {
    const before = JSON.stringify([[...t.videos.values()], t.events, [...t.files.keys()]]);
    expect(await t.service.setOwnerThumbnail(boss, "v1", bytes())).toEqual({ ok: false, reason: "invalid", message });
    expect(t.log).toEqual([]);
    expect(JSON.stringify([[...t.videos.values()], t.events, [...t.files.keys()]])).toBe(before);
  });
});
