import Link from "next/link";
import { WaitingThumbnails } from "@/components/thumbnails/WaitingThumbnails";
import { ownerPath, ownerThumbnailsPath } from "@/lib/routes";
import { requireOwner } from "@/lib/session";
import { thumbnailService } from "@/lib/thumbnails/instance";

/** Live videos whose creator added a new thumbnail: the current picture beside the new one, to approve or decline. Owners only. */
export async function OwnerThumbnailsScreen() {
  const actor = await requireOwner(ownerThumbnailsPath());
  const items = (await thumbnailService().listWaiting(actor)) ?? [];
  return (
    <div className="flex flex-col gap-space-8">
      <div className="flex flex-col gap-space-2">
        <h1 className="m-0 font-display text-title text-ink">Thumbnails</h1>
        <p className="m-0 text-body-lg text-slate">
          New images on live videos wait here. Learners keep seeing the current thumbnail until you approve the new one.
        </p>
      </div>
      <WaitingThumbnails
        items={items.map((item) => ({
          videoId: item.videoId,
          title: item.title.trim() || "Untitled video",
          creatorName: item.creatorName,
          currentUrl: item.current?.url ?? null,
          waitingUrl: item.waiting.url,
          waitingLabel: `${item.waiting.width}×${item.waiting.height}`,
        }))}
      />
      <Link href={ownerPath()} className="inline-flex min-h-11 items-center self-start text-label underline">
        Back to the review queue
      </Link>
    </div>
  );
}
