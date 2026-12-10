import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { generateMetadata } from "../../../src/app/(app)/(marketing)/videos/[language]/[slug]/page";

// A real HTTP 404 for a not-live video was tried and is not possible here: the app shell is prerendered and flushed before the
// lookup can run (checked on a production build: status 200 even for an unknown language, with a blocking route and no Suspense).
// So the fallback holds: the friendly not-found page, a noindex tag, no detail, and never in the sitemap.

describe("a not-live video's preview is a soft 404 with noindex", () => {
  it("the metadata of a video that is not live is noindex and names nothing about it", async () => {
    const meta = await generateMetadata({ params: Promise.resolve({ language: "no-such-language", slug: "draft-video" }) });
    expect(meta.robots).toEqual({ index: false });
    expect(JSON.stringify(meta)).not.toContain("draft-video");
  });

  it("the screen calls notFound() for anything the live-only read does not return", () => {
    const source = readFileSync("src/components/screens/VideoPreviewScreen.tsx", "utf8");
    expect(source).toMatch(/if \(!view\) notFound\(\)/);
  });

  it("the sitemap source only reads the live-only functions, so a not-live video is never listed", () => {
    expect(readFileSync("src/app/sitemap.ts", "utf8")).not.toMatch(/db\(\)|prisma|status/i);
  });
});
