import { notFound } from "next/navigation";
import { VideoPreview } from "@/components/marketing/VideoPreview";
import { getHosts, getVideoPreview, getVideos } from "@/lib/content";
import { minutesOf } from "@/lib/content/library";
import { languageName } from "@/lib/language-name";
import { getLanguageBySlug, isAvailable } from "@/lib/languages";

type Props = Parameters<typeof VideoPreview>[0];

/**
 * What the public preview of a LIVE video shows (spec 017, FR-049), or undefined for anything else. It reads through the live-only
 * content functions, so a video that is Draft, in review, Rejected or REMOVED gives undefined, the same as a missing one. It never touches
 * a playback id or token.
 */
export async function getVideoPreviewView({ language: slug, slug: videoSlug }: { language: string; slug: string }): Promise<Props | undefined> {
  const language = getLanguageBySlug(slug);
  if (!language || !isAvailable(language)) return undefined;
  const found = await getVideoPreview(slug, videoSlug);
  if (!found) return undefined;
  const [videos, hosts] = await Promise.all([getVideos(slug), getHosts(slug)]);
  const hostName = new Map(hosts.map((h) => [h.slug, h.name]));
  const more = videos
    .filter((v) => v.level === found.video.level && v.slug !== videoSlug && hostName.has(v.host))
    .slice(0, 3)
    .map((v) => ({ slug: v.slug, title: v.title, minutes: minutesOf(v.durationSeconds), hostName: hostName.get(v.host)!, thumbnail: v.thumbnail }));
  return { languageSlug: slug, languageName: languageName(language), video: found.video, description: found.description, host: found.host, minutes: `${minutesOf(found.video.durationSeconds)} min`, more };
}

/** The preview as a screen (used by tests): not-found for anything that is not live. */
export async function VideoPreviewScreen({ params }: { params: Promise<{ language: string; slug: string }> }) {
  const view = await getVideoPreviewView(await params);
  if (!view) notFound();
  return <VideoPreview {...view} />;
}
