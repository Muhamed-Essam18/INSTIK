# Contract: Server actions and the frame route

Actions live in `src/lib/thumbnails/actions.ts` (`"use server"`). Each one checks the role again on the server (`requireCreator` or
`requireOwner`), validates input with zod, and hands over to the thumbnail service. None returns a Mux id, a token, or another person's data.
Files arrive as `FormData` (field `image`, plus `videoId`), the same way the host photo does; `next.config.ts` already allows a 3 MB body.

Result shape: `{ ok: true, ... }` or `{ ok: false, message }` where `message` is one of the kind messages (never a raw error). Reasons:
`not-found` (also for a video the creator does not own, so nothing is revealed), `not-allowed`, `not-set-up` (no Blob token), `invalid` (one of the
six image reasons or a bad moment), `failed` (storage or database failure; the old picture is untouched).

## Creator actions (role: creator, own videos only)

| Action | Input | Does | Success returns |
|---|---|---|---|
| `setCreatorThumbnail` | `FormData { videoId, image }` | Checks the image; if the video is Approved, stores it as `WAITING`, otherwise as `CREATOR` (replacing the old one). Event `ADDED` or `REPLACED`. | `{ ok: true, state: "saved" \| "waiting" }` |
| `removeCreatorThumbnail` | `{ videoId }` | Removes `CREATOR` and any `WAITING` at once. Event `REMOVED`. A no-op when there is none. | `{ ok: true }` |
| `cancelWaitingThumbnail` | `{ videoId }` | Removes only the creator's own `WAITING` image. Event `REMOVED`. | `{ ok: true }` |

Ownership: the service loads the video through the creator's own scope (`creator-reads`): a video that is not theirs, or is soft-deleted, answers
`not-found`, exactly like a missing one (constitution XI). A paused creator is refused like on every other creator write (`not-allowed`).
Statuses: allowed in every status except a soft-deleted video. For Approved it goes to `WAITING`; for Rejected it is stored but never shown.

## Owner actions (role: owner)

| Action | Input | Does | Success returns |
|---|---|---|---|
| `setOwnerThumbnail` | `FormData { videoId, image }` | Checks and stores as `OWNER` (replacing). Allowed for videos In review or in Changes requested (the review page). Event `ADDED` or `REPLACED`. | `{ ok: true }` |
| `removeOwnerThumbnail` | `{ videoId }` | Removes `OWNER`. Event `REMOVED`. | `{ ok: true }` |
| `setFrameMoment` | `{ videoId, seconds: number \| null }` | `checkMoment` against the video's length (a video with no length yet: `not-ready`); null clears it. Event `MOMENT_SET`. | `{ ok: true, seconds }` |
| `approveWaitingThumbnail` | `{ videoId }` | In one transaction replaces `CREATOR` with the `WAITING` row, bumps the version, writes `APPROVED`; deletes the old file after commit. `not-found` when nothing is waiting. | `{ ok: true }` |
| `declineWaitingThumbnail` | `{ videoId, note }` | `note` 1 to 500 characters (trimmed); deletes `WAITING`, writes `DECLINED` with the note; deletes the file after commit. | `{ ok: true }` |

Every successful write bumps `Video.thumbnailVersion` where the visible picture can change, writes one `ThumbnailEvent`, and calls
`revalidatePath` for the screens that show it (the owner and creator pages; learner pages read on request).

## Order inside every write that stores a file

1. Check the role and the video. 2. Check the image. 3. Put the new file in Blob. 4. Write the database (row, version, event) in one
transaction; on failure delete the new file and answer `failed`. 5. Delete the old file (a failure here is logged and ignored: an orphan
file is harmless, a missing thumbnail is not).

## Frame route (learner contexts)

`GET /api/thumbnails/<videoId>/frame?t=<int>&v=<int>`

- Reads the video with `approvedOnly`; any other video, a missing one, or a video with no playback id or a non-Mux source answers `404` (the same answer for all, so status is not revealed).
- Ignores `t` when it is outside the video's length and uses the effective moment instead; `v` is not trusted, it only varies the address.
- Builds the Mux frame address (signed with a seven-day token when the video is signed) and answers `302` with
  `Cache-Control: public, max-age=3600, s-maxage=86400`.
- Public, because locked videos still show their thumbnail to signed-out visitors (FR-010). The result is a single still frame at 640 px wide.

## Tests required

- A creator calling any creator action for another creator's video gets `not-found` and nothing changes.
- A learner and a signed-out caller are refused by every action (`requireCreator` / `requireOwner`).
- Approved video: creator add goes to `WAITING` and the learner read still returns the old picture.
- Approve and decline paths, including the required decline note, and both leave exactly one event.
- The frame route returns 404 for In review, Rejected, Draft, deleted and unknown videos, and 302 for Approved ones, free and signed.
- Storage failure at each step leaves the old picture and no half-written row.
