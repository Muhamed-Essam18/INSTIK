import { describe, expect, it } from "vitest";
import { readImageSize } from "@/lib/thumbnails/image-info";
import { jpeg, png, webpExtended, webpLossless, webpLossy } from "./images";

describe("readImageSize", () => {
  it("reads PNG, JPEG (skipping other segments) and the three WebP kinds", () => {
    expect(readImageSize(png(1920, 1080))).toEqual({ width: 1920, height: 1080 });
    expect(readImageSize(jpeg(1280, 720))).toEqual({ width: 1280, height: 720 });
    expect(readImageSize(webpLossy(1600, 900))).toEqual({ width: 1600, height: 900 });
    expect(readImageSize(webpLossless(1600, 900))).toEqual({ width: 1600, height: 900 });
    expect(readImageSize(webpExtended(2560, 1440))).toEqual({ width: 2560, height: 1440 });
  });

  it("returns null for truncated, unknown or empty data and never throws", () => {
    expect(readImageSize(new Uint8Array(0))).toBeNull();
    expect(readImageSize(png(1920, 1080).slice(0, 15))).toBeNull();
    expect(readImageSize(jpeg(1920, 1080).slice(0, 10))).toBeNull();
    expect(readImageSize(webpLossy(1, 1).slice(0, 14))).toBeNull();
    expect(readImageSize(new TextEncoder().encode("hello, not a picture"))).toBeNull();
    expect(readImageSize(new Uint8Array([0xff, 0xd8, 0xff]))).toBeNull();
  });

  it("returns null for a zero size", () => {
    expect(readImageSize(png(0, 0))).toBeNull();
  });
});
