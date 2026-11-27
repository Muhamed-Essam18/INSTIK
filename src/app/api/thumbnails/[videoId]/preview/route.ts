import { getOwnFrameUrl } from "@/lib/content/creator-reads";
import { getActor } from "@/lib/session";
import { checkMoment } from "@/lib/thumbnails/rules";
import { ForbiddenError } from "@/lib/roles/forbidden";

// The frame of a video that may not be Approved yet, for the creator who owns it and for owners (spec 013). The same answer (404) for a
// missing video, someone else's video, a learner and nobody signed in, so nothing is revealed. Never cached for anyone else.

const notFound = () => new Response("Not found", { status: 404 });

export async function GET(request: Request, ctx: RouteContext<"/api/thumbnails/[videoId]/preview">) {
  const { videoId } = await ctx.params;
  const actor = await getActor();
  if (!actor || (actor.role !== "creator" && actor.role !== "owner")) return notFound();

  const param = new URL(request.url).searchParams.get("t");
  const asked = param === null || param.trim() === "" ? undefined : Number(param);

  try {
    // A second outside the video is ignored by the frame address (the video's own moment applies).
    const location = await getOwnFrameUrl(actor, videoId, asked !== undefined && checkMoment(asked, Number.MAX_SAFE_INTEGER).ok ? asked : undefined);
    if (!location) return notFound();
    return new Response(null, { status: 302, headers: { Location: location, "Cache-Control": "private, max-age=300" } });
  } catch (error) {
    if (error instanceof ForbiddenError) return notFound();
    throw error;
  }
}
