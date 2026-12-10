import { describe, expect, it } from "vitest";
import { siteUrl } from "@/lib/site";

// The sitemap and robots rules moved to tests/unit/seo (spec 017): they now include legal pages, hosts and live video previews.

describe("siteUrl", () => {
  it("prefers SITE_URL, then the Vercel production URL, then localhost", () => {
    expect(siteUrl({ SITE_URL: "https://instik.example/", VERCEL_PROJECT_PRODUCTION_URL: "x.vercel.app" })).toBe(
      "https://instik.example",
    );
    expect(siteUrl({ VERCEL_PROJECT_PRODUCTION_URL: "x.vercel.app" })).toBe("https://x.vercel.app");
    expect(siteUrl({})).toBe("http://localhost:3000");
  });
});
