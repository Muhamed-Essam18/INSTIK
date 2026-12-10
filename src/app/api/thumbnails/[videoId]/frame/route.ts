import { accessForVideo } from "@/lib/access/store";
import { getVideoForFrame } from "@/lib/content";

import { frameUrl } from "@/lib/thumbnails/frame-url";
import { checkMoment } from "@/lib/thumbnails/rules";

// The frame of an Approved video as a stable address on our site (spec 013, research R6): lists never hold an expiring Mux URL, and a locked
// video still shows its thumbnail to signed-out visitors. Only a single still frame is ever returned, never the video.

const notFound = () => new Response("Not found", { status: 404 });

export async function GET(request: Request, ctx: RouteContext<"/api/thumbnails/[videoId]/frame">) {
  const { videoId } = await ctx.params;
  const video = await getVideoForFrame(videoId);
  // A missing video, one that is not Approved, one with no Mux id and one with no frame address all answer the same.
  if (!video) return notFound();

  // `t` only varies the address; it is used when it is inside the video, otherwise the owner's pick or the default applies.
  const param = new URL(request.url).searchParams.get("t");
  const asked = param === null || param.trim() === "" ? NaN : Number(param);
  const moment = video.durationSeconds !== null && checkMoment(asked, video.durationSeconds).ok ? asked : video.thumbnailMoment;
  const location = frameUrl({
    playbackId: video.playbackId,
    access: await accessForVideo(video.languageCode, video.id),
    durationSeconds: video.durationSeconds,
    thumbnailMoment: moment,
  });
  if (!location) return notFound();

  return new Response(null, {
    status: 302,
    headers: { Location: location, "Cache-Control": "public, max-age=3600, s-maxage=86400" },
  });
}
