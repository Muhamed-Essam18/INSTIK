import { notFound } from "next/navigation";
import { getVideoPreview } from "@/lib/content";
import { levelName, type LevelNumber } from "@/lib/levels/rules";
import { ogCard, ogSize } from "@/lib/seo/og";
import { siteUrl } from "@/lib/site";

export const size = ogSize;
export const contentType = "image/png";
export const alt = "Instik video";

/** The share image of a LIVE video: its picture, title and host. Anything that is not live answers not-found and exposes nothing. */
export default async function Image({ params }: { params: Promise<{ language: string; slug: string }> }) {
  const { language, slug } = await params;
  const found = await getVideoPreview(language, slug);
  if (!found) notFound();
  const thumb = found.video.thumbnail;
  const picture = thumb && thumb.kind !== "none" ? new URL(thumb.src, siteUrl()).toString() : null;
  return ogCard({ title: found.video.title, subtitle: `${levelName(found.video.level as LevelNumber)} · with ${found.host.name}`, picture });
}
