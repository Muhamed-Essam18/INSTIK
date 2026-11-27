import { dateTime } from "@/lib/review/format";
import type { HistoryEntry } from "@/lib/review/service";
import { thumbnailHistoryLabel } from "@/lib/creator/list";
import type { ThumbnailEventRecord } from "@/lib/thumbnails/service";

const label: Record<string, string> = {
  IN_REVIEW: "Submitted for review",
  CHANGES_REQUESTED: "Changes requested",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  PROCESSING: "Processing",
  UPLOADING: "Uploading",
  DRAFT: "Back to draft",
};

/** The video's history, newest first: what happened, who did it, when, the note, and a mark when a decision's email did not go out. */
export function ReviewHistory({ items, thumbnailEvents = [] }: { items: readonly HistoryEntry[]; thumbnailEvents?: readonly ThumbnailEventRecord[] }) {
  // Thumbnail changes sit in the same list by time (spec 013, FR-015); a frame moment names the second.
  const merged = [
    ...items.map((item) => ({ ...item, text: label[item.toStatus] ?? item.toStatus, key: item.id })),
    ...thumbnailEvents.map((e, i) => ({
      id: `thumb-${i}`,
      key: `thumb-${i}-${e.createdAt.toISOString()}`,
      toStatus: "DRAFT" as const,
      actorLabel: e.actorLabel,
      note: e.note,
      createdAt: e.createdAt,
      emailFailed: false,
      text: e.kind === "MOMENT_SET" ? (e.momentSeconds === null ? "Thumbnail frame set back to the default" : `Thumbnail frame set to ${e.momentSeconds} s`) : thumbnailHistoryLabel(e.kind),
    })),
  ].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  if (merged.length === 0) return <p className="m-0 text-body text-slate">No history yet.</p>;
  return (
    <ol className="m-0 flex list-none flex-col gap-space-3 p-0">
      {merged.map((item) => (
        <li key={item.key} className="flex flex-col gap-1 rounded-lg border border-hairline bg-paper p-space-4">
          <p className="m-0 text-label text-ink">
            {item.text} <span className="font-normal text-slate">· {item.actorLabel} · {dateTime(item.createdAt)}</span>
            {item.emailFailed && <span className="ml-space-2 rounded-pill bg-coral-tint px-space-2 py-0.5 text-caption">Email not sent</span>}
          </p>
          {item.note && <p className="m-0 text-body text-ink">{item.note}</p>}
        </li>
      ))}
    </ol>
  );
}
