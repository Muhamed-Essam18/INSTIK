import type { Metadata } from "next";
import { Suspense } from "react";
import { PageFallback } from "@/components/screens/PageFallback";
import { VideoPreviewScreen } from "@/components/screens/VideoPreviewScreen";
import { getVideoPreview } from "@/lib/content";
import { levelName, type LevelNumber } from "@/lib/levels/rules";
import { previewPath } from "@/lib/routes";
import { pageMeta } from "@/lib/seo/meta";

type Params = Promise<{ language: string; slug: string }>;

// The public preview of a live video (spec 017, FR-049): crawlable, in the sitemap, never plays the video.
// A video that is not live shows the friendly not-found page with a noindex tag. It is a "soft" 404 (HTTP 200): a real 404 status
// was tried (a blocking route with no Suspense in the page), but the app shell around every page is prerendered and flushed before
// the lookup can run, so the status is already sent. docs/launch.md keeps this under Open items.

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { language, slug } = await params;
  const found = await getVideoPreview(language, slug);
  if (!found) return { title: "Page not found · Instik", robots: { index: false } };
  const level = found.video.level as LevelNumber;
  const text = found.description?.trim() || `${found.video.title}, a ${levelName(level)} video with ${found.host.name} on Instik.`;
  return pageMeta({ title: `${found.video.title} · Instik`, description: text.slice(0, 200), path: previewPath(language, slug) });
}

/** Reads the database, so it renders behind Suspense. */
export default function VideoPreviewPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<PageFallback />}>
      <VideoPreviewScreen params={params} />
    </Suspense>
  );
}
