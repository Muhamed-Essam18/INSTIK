import type { MetadataRoute } from "next";
import { LEGAL_KINDS, LEGAL_SLUGS } from "@/lib/legal/placeholders";
import { aboutPath, hostPath, landingPath, legalPath, libraryPath, previewPath, pricingPath } from "@/lib/routes";

// The sitemap and robots rules (spec 017, FR-034 and FR-035). Pure, so a test can check them. The inputs are the live-only reads, so a
// video that is not live (Draft, Uploading, Processing, In review, Changes requested, Rejected, REMOVED) can never be listed.

export type SitemapLanguage = { slug: string; hosts: string[]; videos: string[] };

export function buildSitemap(base: string, languages: readonly SitemapLanguage[]): MetadataRoute.Sitemap {
  const at = (path: string) => (path === "/" ? base : `${base}${path}`);
  const paths = [
    landingPath(),
    pricingPath(),
    aboutPath(),
    ...LEGAL_KINDS.map((k) => legalPath(LEGAL_SLUGS[k])),
    ...languages.flatMap((l) => [libraryPath(l.slug), ...l.hosts.map((h) => hostPath(l.slug, h)), ...l.videos.map((v) => previewPath(l.slug, v))]),
  ];
  return paths.map((path) => ({ url: at(path) }));
}

/** What crawlers must stay out of. The video preview (`/videos/`) is allowed; the watch, roadmap and done routes are not. */
export const DISALLOWED = [
  "/owner",
  "/creator",
  "/settings",
  "/sign-in",
  "/onboarding",
  "/invite",
  "/billing",
  "/api/",
  "/learn/*/watch",
  "/learn/*/roadmap",
  "/learn/*/done",
] as const;

export function buildRobots(base: string): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: ["/", "/videos/"], disallow: [...DISALLOWED] },
    sitemap: `${base}/sitemap.xml`,
  };
}
