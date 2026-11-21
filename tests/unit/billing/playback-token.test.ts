import { generateKeyPairSync, createVerify } from "node:crypto";
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ env: vi.fn() }));
vi.mock("@/lib/env", () => ({ env: mocks.env }));

import { issuePlaybackTokens, signPreviewTokens, signTokens, tokenLifetimeSeconds } from "@/lib/billing/playback";

const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
const privateB64 = Buffer.from(pem).toString("base64");
const now = new Date("2026-11-09T12:00:00Z");
const nowSeconds = Math.floor(now.getTime() / 1000);

const decode = (token: string) => {
  const [h, p] = token.split(".");
  return { header: JSON.parse(Buffer.from(h, "base64url").toString()), payload: JSON.parse(Buffer.from(p, "base64url").toString()) };
};
const verifies = (token: string) => {
  const [h, p, s] = token.split(".");
  return createVerify("RSA-SHA256").update(`${h}.${p}`).verify(publicKey, Buffer.from(s, "base64url"));
};

const logged = vi.spyOn(console, "error").mockImplementation(() => {});

beforeEach(() => {
  logged.mockClear();
  mocks.env.mockReset();
  mocks.env.mockReturnValue({ MUX_SIGNING_KEY_ID: "kid-1", MUX_SIGNING_PRIVATE_KEY: privateB64 });
});

describe("signTokens", () => {
  it("makes three RS256 tokens that verify with the public key", () => {
    const tokens = signTokens("pb123", 500, "kid-1", privateB64, now);
    for (const token of Object.values(tokens)) expect(verifies(token)).toBe(true);
  });

  it("sets kid, subject, audience and expiry", () => {
    const tokens = signTokens("pb123", 500, "kid-1", privateB64, now);
    expect(decode(tokens.playback)).toEqual({
      header: { alg: "RS256", typ: "JWT", kid: "kid-1" },
      payload: { sub: "pb123", aud: "v", exp: nowSeconds + 3600 },
    });
    expect(decode(tokens.thumbnail).payload.aud).toBe("t");
    expect(decode(tokens.storyboard).payload.aud).toBe("s");
  });

  it("lasts an hour for a short video and twice the length for a long one", () => {
    expect(tokenLifetimeSeconds(500)).toBe(3600);
    expect(tokenLifetimeSeconds(3000)).toBe(6000);
    expect(decode(signTokens("pb", 3000, "k", privateB64, now).playback).payload.exp).toBe(nowSeconds + 6000);
  });
});

describe("issuePlaybackTokens (the learner watch page, after the access check)", () => {
  const video = { playbackId: "pb123", durationSeconds: 500 };

  it("signs a Mux video whatever its access label: a free upload has a signed playback id too", () => {
    const outcome = issuePlaybackTokens(video, now);
    expect(outcome.status).toBe("tokens");
    if (outcome.status === "tokens") expect(verifies(outcome.tokens.playback)).toBe(true);
    // The access label is not an input: the caller has already decided who may watch, and a locked learner never gets here.
    expect(issuePlaybackTokens({ ...video, access: "free" } as typeof video, now).status).toBe("tokens");
    expect(issuePlaybackTokens({ ...video, access: "full" } as typeof video, now).status).toBe("tokens");
  });

  it("needs nothing for the sample clip or a video with no playback id", () => {
    expect(issuePlaybackTokens({ ...video, playbackId: "sample-clip" }, now)).toEqual({ status: "not-needed" });
    expect(issuePlaybackTokens({ ...video, playbackId: undefined }, now)).toEqual({ status: "not-needed" });
    expect(logged).not.toHaveBeenCalled();
  });

  it("says unavailable, and logs the reason and the video, when the signing settings are missing", () => {
    mocks.env.mockReturnValue({});
    expect(issuePlaybackTokens(video, now, { videoSlug: "video-upload-test-3" })).toEqual({ status: "unavailable", reason: "no-signing-key" });
    expect(logged).toHaveBeenCalledWith("[playback] no token issued", { reason: "no-signing-key", video: "video-upload-test-3" });
  });

  it("says unavailable instead of throwing when the key cannot sign, and logs only the error name", () => {
    const badKey = Buffer.from("not a key").toString("base64");
    mocks.env.mockReturnValue({ MUX_SIGNING_KEY_ID: "kid-1", MUX_SIGNING_PRIVATE_KEY: badKey });
    expect(issuePlaybackTokens(video, now, { videoSlug: "v" })).toEqual({ status: "unavailable", reason: "signing-failed" });
    expect(logged).toHaveBeenCalledTimes(1);
    const text = JSON.stringify(logged.mock.calls);
    expect(text).toContain("signing-failed");
    for (const secret of [badKey, "not a key", "kid-1", "pb123"]) expect(text).not.toContain(secret);
  });
});

describe("signPreviewTokens (owner review and a creator's own video)", () => {
  it("signs all three tokens for the video's own playback id, whatever the access", () => {
    const tokens = signPreviewTokens({ playbackId: "pb123", durationSeconds: 500 }, now)!;
    expect(decode(tokens.playback).payload).toMatchObject({ sub: "pb123", aud: "v" });
    expect(decode(tokens.thumbnail).payload).toMatchObject({ sub: "pb123", aud: "t" });
    expect(decode(tokens.storyboard).payload).toMatchObject({ sub: "pb123", aud: "s" });
    for (const token of Object.values(tokens)) expect(verifies(token)).toBe(true);
  });

  it("returns null for no playback id, the sample clip or missing signing settings, and logs the missing settings", () => {
    expect(signPreviewTokens({ playbackId: null }, now)).toBeNull();
    expect(signPreviewTokens({ playbackId: "sample-clip" }, now)).toBeNull();
    expect(logged).not.toHaveBeenCalled();
    mocks.env.mockReturnValue({});
    expect(signPreviewTokens({ playbackId: "pb123" }, now)).toBeNull();
    expect(logged).toHaveBeenCalledWith("[playback] no token issued", expect.objectContaining({ reason: "no-signing-key" }));
  });
});

describe("who may call which signer", () => {
  const read = (file: string) => readFileSync(file, "utf8");
  const users = (name: string) =>
    ["src/components/screens/OwnerReviewScreen.tsx", "src/app/(creator)/creator/videos/[id]/page.tsx", "src/components/screens/WatchScreen.tsx"].filter((f) => read(f).includes(name));

  it("only the owner review screen and a creator's own video page use the preview signer", () => {
    expect(users("signPreviewTokens")).toEqual(["src/components/screens/OwnerReviewScreen.tsx", "src/app/(creator)/creator/videos/[id]/page.tsx"]);
  });

  it("the learner watch page issues tokens only after the access check, and never uses the preview signer", () => {
    expect(users("issuePlaybackTokens")).toEqual(["src/components/screens/WatchScreen.tsx"]);
    expect(read("src/components/screens/WatchScreen.tsx")).toMatch(/requireVideoAccess[\s\S]*issuePlaybackTokens/);
  });

  it("the review screen requires an owner and the creator page requires the creator before signing", () => {
    expect(read("src/components/screens/OwnerReviewScreen.tsx")).toMatch(/requireOwner[\s\S]*signPreviewTokens/);
    expect(read("src/app/(creator)/creator/videos/[id]/page.tsx")).toMatch(/requireCreator[\s\S]*getOwnPlayback[\s\S]*signPreviewTokens/);
  });
});
