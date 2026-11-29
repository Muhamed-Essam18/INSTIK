import { generateKeyPairSync } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const mocks = vi.hoisted(() => ({ env: vi.fn() }));
vi.mock("@/lib/env", () => ({ env: mocks.env }));

import { frameUrl, frameUrlAt } from "@/lib/thumbnails/frame-url";

const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const privateB64 = Buffer.from(privateKey.export({ type: "pkcs8", format: "pem" }).toString()).toString("base64");
const now = new Date("2026-11-09T12:00:00Z");
const claims = (url: string) => {
  const token = new URL(url).searchParams.get("token") as string;
  return JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString());
};

beforeEach(() => {
  mocks.env.mockReset();
  mocks.env.mockReturnValue({ MUX_SIGNING_KEY_ID: "kid", MUX_SIGNING_PRIVATE_KEY: privateB64 });
});

describe("frameUrl", () => {
  const video = { playbackId: "pb123", access: "free", durationSeconds: 60 };

  it("builds a public address for a free video at the default moment, with no token", () => {
    expect(frameUrl(video, now)).toBe("https://image.mux.com/pb123/thumbnail.jpg?time=15&width=640&fit_mode=smartcrop");
  });

  it("uses the owner's moment when it is inside the video", () => {
    expect(frameUrl({ ...video, thumbnailMoment: 12 }, now)).toContain("time=12");
    expect(frameUrl({ ...video, thumbnailMoment: 99 }, now)).toContain("time=15");
  });

  it("signs a full-access video with claims that match the address", () => {
    const url = frameUrl({ ...video, access: "full" }, now) as string;
    expect(claims(url)).toMatchObject({ sub: "pb123", aud: "t", time: 15, width: 640, fit_mode: "smartcrop" });
  });

  it("is null with no playback id, no length, no key for a signed video, or for the sample clip", () => {
    expect(frameUrl({ ...video, playbackId: null }, now)).toBeNull();
    expect(frameUrl({ ...video, durationSeconds: null }, now)).toBeNull();
    expect(frameUrl({ ...video, playbackId: "sample-clip" }, now)).toBeNull();
    mocks.env.mockReturnValue({});
    expect(frameUrl({ ...video, access: "full" }, now)).toBeNull();
    expect(frameUrl(video, now)).not.toBeNull();
  });

  it("frameUrlAt uses the given second", () => {
    expect(frameUrlAt(video, 7, now)).toContain("time=7");
  });
});
