import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { getHosts, getVideos } from "@/lib/content";
import { isAvailable, languages } from "@/lib/languages";
import { buildSitemap } from "@/lib/seo/sitemap";
import { siteUrl } from "@/lib/site";

/**
 * Public pages, the four legal pages, and for each available language its library, its hosts and the preview of every LIVE video.
 * Both reads are the learner-facing, live-only ones, so nothing that is not live can appear here.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection(); // reads the database, so it is built per request, never at build time
  const entries = await Promise.all(
    languages.filter(isAvailable).map(async (language) => {
      const [hosts, videos] = await Promise.all([getHosts(language.slug), getVideos(language.slug)]);
      return { slug: language.slug, hosts: hosts.map((h) => h.slug), videos: videos.map((v) => v.slug) };
    }),
  );
  return buildSitemap(siteUrl(), entries);
}
