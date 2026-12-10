import type { MetadataRoute } from "next";
import { buildRobots } from "@/lib/seo/sitemap";
import { siteUrl } from "@/lib/site";

// Crawlers may read the public pages and the video previews. They stay out of the owner, creator and account areas, the API,
// and the routes that need an account (watch, roadmap, done). The page metadata of those areas also says noindex.
export default function robots(): MetadataRoute.Robots {
  return buildRobots(siteUrl());
}
