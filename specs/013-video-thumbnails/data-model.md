# Data Model: Video Thumbnails

One migration adds two tables, two enums and two `Video` columns. A follow-up migration adds the append-only trigger for the event table
(same pattern as `VideoStatusEvent`). Every rule marked "code" is checked in code (the schema stays simple, as elsewhere in this project).

## Enums

- `ThumbnailSlot`: `CREATOR`, `OWNER`, `WAITING`. `WAITING` is a creator image on a live video that no owner has approved yet.
- `ThumbnailEventKind`: `ADDED`, `REPLACED`, `REMOVED`, `MOMENT_SET`, `APPROVED`, `DECLINED`.

## VideoThumbnail (new)

One stored picture for a video. At most one row per video and slot (`@@unique([videoId, slot])`).

| Field | Type | Rule |
|---|---|---|
| id | String (cuid) | |
| videoId | String | relation to `Video`, `onDelete: Cascade` |
| slot | ThumbnailSlot | `CREATOR` and `WAITING` only for the video's own creator; `OWNER` only for an owner (code) |
| url | String | public Blob address under `video-thumbnails/<videoId>/`; never shown to learners when `slot = WAITING` |
| contentType | String | `image/jpeg`, `image/png` or `image/webp`, from the real bytes (code) |
| bytes | Int | 1 to 2,097,152 (code) |
| width | Int | at least 1280 (code) |
| height | Int | at least 720; width / height within 1% of 16:9 (code) |
| addedById | String? | the acting user; `onDelete: SetNull` |
| addedByLabel | String | readable later (the person's name then); never empty |
| createdAt | DateTime | `@default(now())` |

Index: `@@index([videoId])`.

**Never stored**: the resolved thumbnail. It is worked out on read from these rows, `Video.thumbnailMoment`, `Video.durationSeconds` and the playback id.

## ThumbnailEvent (new, append-only)

| Field | Type | Rule |
|---|---|---|
| id | String (cuid) | |
| videoId | String | relation to `Video`, `onDelete: Cascade` |
| kind | ThumbnailEventKind | |
| slot | ThumbnailSlot? | which picture; null for `MOMENT_SET` |
| momentSeconds | Int? | set for `MOMENT_SET`; 0 to the video's length (code); null when the owner clears it |
| actorId | String? | `onDelete: SetNull` |
| actorLabel | String | "You"-style labels are made when read; stored as the person's name, or "system"; never empty |
| note | String? | required (not blank) for `DECLINED`, at most 500 characters (code); otherwise null |
| createdAt | DateTime | `@default(now())` |

Index: `@@index([videoId, createdAt])`. Rows are never updated or deleted, except when the video row itself goes (cascade); a trigger
refuses `UPDATE` and direct `DELETE` like `VideoStatusEvent`.

## Video (two new columns)

| Field | Type | Rule |
|---|---|---|
| thumbnailMoment | Int? | the owner's pick for the automatic frame, in whole seconds; null means the default moment; 0 to `durationSeconds` (code) |
| thumbnailVersion | Int | `@default(0)`; +1 on every change that can alter what is shown (add, replace, remove, approve, moment set); used as the `v` in addresses so caches never serve a stale picture |

New relations on `Video`: `thumbnails VideoThumbnail[]` and `thumbnailEvents ThumbnailEvent[]`.

## State and transitions

Creator image on a video that is **not** Approved (Draft, Uploading, Processing, In review, Changes requested):

```text
none --add--> CREATOR --replace--> CREATOR (old file deleted after commit) --remove--> none
```

Creator image on an **Approved** video:

```text
add / replace --> WAITING (one only; a newer one replaces it)
WAITING --approve (owner)--> CREATOR (old CREATOR file deleted)       event APPROVED, version +1
WAITING --decline (owner, note)--> deleted                            event DECLINED with note
remove --> CREATOR deleted at once (and any WAITING deleted)          event REMOVED, version +1
```

When a video is **approved** (review decision) while it holds a `WAITING` row: not possible by construction, because `WAITING` only
exists on videos that were already Approved. If a video leaves Approved and comes back (not part of today's status path), a `WAITING`
row is treated like any other leftover and the owner sees it on the Thumbnails page.

Owner image (any status the owner can open in review): `none <-> OWNER`, immediate, events `ADDED | REPLACED | REMOVED`.

Owner moment: `Video.thumbnailMoment` set or cleared, immediate, event `MOMENT_SET`. A new video version keeps the moment when it is still
inside the new length; otherwise the reader treats it as null (default moment) without writing.

## What learners can read

`reads.ts` returns, for Approved videos only (`approvedOnly`), the `CREATOR` and `OWNER` rows (never `WAITING`), the moment, the version, the
duration and the playback id. The resolver turns them into `{ kind, src }`.

## What each role can read

| Role | Reads |
|---|---|
| Learner / signed out | resolved thumbnail of Approved videos only |
| Creator | own videos only: current rows (`CREATOR`, `WAITING`, owner's `OWNER` as "Instik's image"), latest `DECLINED` note, own events |
| Owner | any video's rows, moment, events, and the waiting list |
