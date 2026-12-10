import type { Metadata } from "next";
import { siteName, siteUrl } from "@/lib/site";

/**
 * Page metadata for public pages: title, description, canonical address, share card. `noindex` for owner, creator and account pages.
 * The share image comes from the nearest `opengraph-image` file (the home image, or the library and video images), so none is named here.
 */
export function pageMeta(input: { title: string; description: string; path: string; noindex?: boolean }): Metadata {
  const url = `${siteUrl()}${input.path}`;
  return {
    title: input.title,
    description: input.description,
    alternates: { canonical: url },
    openGraph: { title: input.title, description: input.description, url, siteName, type: "website" },
    twitter: { card: "summary_large_image", title: input.title, description: input.description },
    robots: input.noindex ? { index: false, follow: false } : undefined,
  };
}
