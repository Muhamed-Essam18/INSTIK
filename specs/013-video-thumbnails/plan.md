# Implementation Plan: Video Thumbnails

**Branch**: `013-video-thumbnails` | **Date**: 2026-11-27 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/013-video-thumbnails/spec.md`

## Summary

Every video resolves to exactly one thumbnail by one pure rule: the creator's image, else the owner's image, else a still frame from the
video at a moment the owner can pick (default: a quarter of the way in), else the calm placeholder card. Creators add, replace and remove
their image on the upload screen and the video status page; owners add an image and pick the frame moment on the review page; on a live
video a creator's new image waits for an owner to approve it on a new owner page. Images are checked on their real bytes (type, size,
16:9, at least 1280×720), stored in Vercel Blob like host photos, and every change is recorded in an append-only history.

Findings that shaped the plan (all checked in the code):

- **The host-photo path already solves most of this.** `host-rules.ts` has `sniffImage` (real bytes, not the declared type) and the 2 MB
  limit; `photo-store.ts` puts files in a public Vercel Blob store under a random name and `host-service.ts` stores the new file before
  forgetting the old one. Thumbnails reuse `sniffImage` and the same store-then-delete order; they add only dimension reading.
- **The Library card has a slot and nothing to fill it.** `VideoCard.tsx` draws a tinted box with the text "[Thumbnail]". `LibraryVideo`,
  `UpNext`, `HostVideoList`, the watch page, the creator video table and the owner queue all need the same picture, so there is one
  `Thumbnail` component and one resolver; no screen picks its own picture.
- **Mux already offers everything the automatic frame needs.** `playback.ts` signs `thumbnail` tokens for locked videos, and creator
  uploads are always signed. A still frame is `image.mux.com/<playback id>/thumbnail.jpg?time=<s>`; signed videos need a token that carries
  the same parameters. No new video host and no new dependency.
- **Locked videos must show their frame to signed-out visitors, and lists are rendered once for many people.** A signed Mux URL cannot be
  baked into a list that is cached or shared. So learner lists carry a stable address on our own site (`/api/thumbnails/<id>/frame`) which
  checks the video is Approved, signs on the server and redirects. A frame is only ever a single still (FR-010, edge case on locked videos).
- **The owner review page only opens videos that are In review or in Changes requested** (`ReviewStore.detail`). A live video with a
  waiting image therefore needs its own owner surface: a small "Thumbnails" page (owner-only utility screen under constitution VI v2.1.0,
  recorded in `docs/design/README.md`), reached from the owner nav and counted in the queue.
- **History is a status log with a required `toStatus`.** Thumbnail changes are not status changes, so they get their own append-only
  table, and the creator and owner history lists merge the two by time.
- **Video files never touch our server (XIII); images may.** Thumbnails are small (2 MB), like host photos, and travel through a server
  action (`bodySizeLimit` is already 3 MB in `next.config.ts`).
- **No cache tags guard learner reads today** (`grep cacheTag` finds only earnings and requests), so replaced images show at the next page
  load without invalidation, and a `?v=` version on each address keeps browsers honest (SC-005).

## Technical Context

**Language/Version**: TypeScript (strict), Node 22 types, React 19.3, Next.js 16.4.5 (App Router, `cacheComponents: true`)

**Primary Dependencies**: existing only: Prisma 7, zod 4, `@vercel/blob`, `next/image`. No new runtime dependency: image sizes are read
from the first bytes of JPEG, PNG and WebP files by a small pure function (reason in research R2).

**Storage**: PostgreSQL via Prisma (one migration: `VideoThumbnail`, `ThumbnailEvent`, two `Video` columns). Image files in the existing public
Vercel Blob store under `video-thumbnails/<video id>/`. The token (`BLOB_READ_WRITE_TOKEN`) stays optional; without it the upload controls
say "not set up" and the automatic frame still works.

**Testing**: Vitest. The resolver, the image checks and the moment rule are pure and tested directly. The service uses the in-memory store
pattern (`createThumbnailService({ store, files, now })`). Role tests: a creator against another creator's video, a learner and nobody against
owner functions. Component tests (jsdom) for `Thumbnail` fallbacks and the upload field; a browser check at 375 and 1280 px.

**Target Platform**: Vercel, desktop and phone web.

**Project Type**: Single Next.js web application (no separate backend).

**Performance Goals**: a card adds one image request and no database query beyond the join already made for the list (thumbnail rows are
included in the same read); a frame redirect answers from one indexed read and is cacheable for a day because its address is versioned.

**Constraints**: 16:9 boxes everywhere with no layout shift (fixed `aspect-video`); a failed image shows the placeholder card of the same size;
learners never see a thumbnail of a video that is not Approved (VIII); creators reach only their own videos' images (XI), checked in the
Data Access Layer; images at most 2 MB; no cropping tool; no animated previews.

**Scale/Scope**: tens to low hundreds of videos per language; at most two stored images and one waiting image per video.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design.*

| Principle | Check | Result |
|---|---|---|
| I. Product source of truth | `docs/product.md` now covers thumbnails (screens 10, 12, 14 and the content model). | Pass |
| II. Brand behaviours | Calm failure states; no shaming copy; every video still shows its host (the card keeps the host line). | Pass |
| III. Honest hours | Untouched. | Pass |
| IV/V. Languages, Arabic | No new learner text in a target language; image alt text is the video title (English interface). | Pass |
| VI. Design fidelity | Creator fields follow `CreatorUpload.dc.html` and `CreatorVideo.dc.html` (updated). Owner controls and the Thumbnails page are owner-only utility screens built from owner components, tokens only, 44 px targets, and recorded in `docs/design/README.md`. | Pass |
| VII. Stack discipline | Next.js, Prisma, Vercel Blob, Mux; no new dependency. Server Components by default; client components only for the file picker, preview and image fallback. Next docs read before writing code (task T001). | Pass |
| VIII. Review-gated publishing | Every learner path (lists, Up next, host pages, player, frame route) goes through `approvedOnly`; a waiting image is never read by learner code. | Pass |
| IX. Quality | Tests for the resolver, image checks, moment rule, permissions and fallbacks; lint, tsc and build before merge. | Pass |
| X. Privacy and security | Server actions validate with zod; bytes are sniffed, not trusted; random file names; the frame route signs on the server and returns no secret. | Pass |
| XI. Roles | Every function takes the acting user; creator scope is by video ownership; tests include a creator reaching another creator's video. | Pass |
| XII. Money | Not involved. | Pass |
| XIII. Direct video upload | Only images go through the server; video files still go straight to Mux. | Pass |

Post-design re-check: unchanged. No violations, so no complexity table.

## Project Structure

### Documentation (this feature)

```text
specs/013-video-thumbnails/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── thumbnail-rules.md
│   ├── server-actions.md
│   └── routes-and-screens.md
└── tasks.md             # created by /speckit-tasks
```

### Source Code (repository root)

```text
prisma/
├── schema.prisma                                   # VideoThumbnail, ThumbnailEvent, Video.thumbnailMoment, Video.thumbnailVersion
└── migrations/<stamp>_video_thumbnails/            # tables and columns; a follow-up adds the append-only trigger for ThumbnailEvent

src/lib/thumbnails/
├── image-info.ts        # pure: width and height from JPEG/PNG/WebP bytes
├── rules.ts             # pure: checkThumbnailImage, defaultMoment, checkMoment, resolveThumbnail, messages
├── frame-url.ts         # server-only: Mux still-frame address, signed when the video is signed
├── service.ts           # createThumbnailService({ store, files, now }): add/replace/remove, approve/decline, set moment, history
├── store.ts             # Prisma store (the only place that queries these tables)
├── file-store.ts        # Vercel Blob put/remove under video-thumbnails/<video id>/
├── reads.ts             # learner reads: the two image rows for Approved videos only; creator/owner reads take the actor
├── actions.ts           # "use server" actions (creator and owner), zod-validated
└── messages.ts          # kind refusal messages

src/app/api/thumbnails/[videoId]/frame/route.ts     # learner frame redirect (Approved only)
src/app/(panel)/owner/thumbnails/page.tsx           # owner: live videos with a waiting image
src/components/thumbnails/
├── Thumbnail.tsx        # client: 16:9 box, image or frame, onError -> PlaceholderCard
├── PlaceholderCard.tsx  # the calm card (moved out of VideoCard)
├── ThumbnailField.tsx   # creator: choose, preview, replace, remove, rules list, messages (upload + status page)
└── OwnerThumbnailControls.tsx   # owner: image, frame moment with preview, waiting image approve/decline

# Edited
src/lib/content/{index,mappers,library,search}.ts   # carry the resolved thumbnail on learner videos
src/lib/creator/{rules,list,creator-reads}.ts       # sixth checklist item (wording from the design), creator rows and history
src/lib/review/{service,store}.ts                   # owner detail/queue include thumbnail data and counts
src/lib/billing/playback.ts                         # a signed frame token with its parameters
src/components/{library/VideoCard,watch/UpNext,host/HostVideoList,player/VideoPlayer}.tsx, creator/{VideoTable,Checklist,UploadForm,CreatorPreview}.tsx, owner/{QueueTable,ReviewWorkspace,OwnerNav}.tsx
src/app/(creator)/creator/videos/[id]/page.tsx, src/app/(creator)/creator/upload/page.tsx
docs/design/README.md                               # records the owner Thumbnails page and review controls

tests/unit/thumbnails/   # image-info, rules, resolve, service, permissions, Thumbnail, ThumbnailField, frame route, approved-only
```

**Structure Decision**: one new module, `src/lib/thumbnails/`, in the shape the repository already uses (pure rules, service with injected
store and files, Prisma store, actions). Learner reads stay in `src/lib/content/` and only gain a join; the Data Access Layer test
(`dal-boundary`) gets the new store and reads files on its allow-list.

## Complexity Tracking

No constitution violations to justify.
