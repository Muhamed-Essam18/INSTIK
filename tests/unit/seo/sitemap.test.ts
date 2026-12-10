import { describe, expect, it } from "vitest";
import { buildRobots, buildSitemap } from "@/lib/seo/sitemap";

const base = "https://instik.online";
const urls = buildSitemap(base, [{ slug: "arabic-egyptian", hosts: ["salma"], videos: ["at-the-cafe", "my-family"] }]).map((e) => e.url);

describe("sitemap (FR-034, FR-035)", () => {
  it("lists the public pages, the four legal pages, the library, hosts and live video previews", () => {
    expect(urls).toEqual(
      expect.arrayContaining([
        base, `${base}/pricing`, `${base}/about`, `${base}/privacy`, `${base}/terms`, `${base}/refunds`, `${base}/imprint`,
        `${base}/learn/arabic-egyptian`, `${base}/learn/arabic-egyptian/hosts/salma`, `${base}/videos/arabic-egyptian/at-the-cafe`, `${base}/videos/arabic-egyptian/my-family`,
      ]),
    );
  });

  it("never lists owner, creator, settings, sign-in, onboarding, billing, api or the watch, roadmap and done routes", () => {
    for (const bad of ["/owner", "/creator", "/settings", "/sign-in", "/onboarding", "/invite", "/billing", "/api", "/watch", "/roadmap", "/done"]) {
      expect(urls.filter((u) => u.includes(bad))).toEqual([]);
    }
  });

  it("lists only the videos it is given (the live-only read feeds it), and nothing else", () => {
    expect(buildSitemap(base, [{ slug: "arabic-egyptian", hosts: [], videos: [] }]).map((e) => e.url).some((u) => u.includes("/videos/"))).toBe(false);
  });

  it("the sitemap source reads only the live-only content functions", async () => {
    const source = (await import("node:fs")).readFileSync("src/app/sitemap.ts", "utf8");
    expect(source).toContain("getVideos");
    expect(source).not.toMatch(/db\(\)|prisma|status/i);
  });
});

describe("robots", () => {
  const robots = buildRobots(base);
  const rules = robots.rules as { allow: string[]; disallow: string[] };
  it("allows the video previews and disallows the private and account areas", () => {
    expect(rules.allow).toContain("/videos/");
    for (const path of ["/owner", "/creator", "/settings", "/sign-in", "/onboarding", "/invite", "/billing", "/api/", "/learn/*/watch", "/learn/*/roadmap", "/learn/*/done"]) {
      expect(rules.disallow).toContain(path);
    }
  });
  it("does not block the whole learn area or the previews, and points at the sitemap", () => {
    expect(rules.disallow).not.toContain("/learn");
    expect(rules.disallow).not.toContain("/videos");
    expect(robots.sitemap).toBe(`${base}/sitemap.xml`);
  });
});
