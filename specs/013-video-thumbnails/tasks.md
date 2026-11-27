---
description: "Task list for Video thumbnails"
---

# Tasks: Video thumbnails

**Input**: Design documents in `/specs/013-video-thumbnails/` (plan.md, spec.md, research.md, data-model.md, contracts/thumbnail-rules.md, contracts/server-actions.md, contracts/routes-and-screens.md, quickstart.md)

**Prerequisites**: Specs 1 to 12 applied. `docs/product.md` already covers thumbnails. Designs: `docs/design/CreatorUpload.dc.html` and `docs/design/CreatorVideo.dc.html` (read both before T030 and T033).

**Tests**: Included (constitution IX; the plan requires tests for the image checks, resolver, moment rule, permissions and fallbacks). Tests live in `tests/unit/thumbnails/`. jsdom cannot lay out CSS, so sizes are asserted through classes and checked in a real browser at 375 px and 1280 px (Final Phase).

**Organization**: By user story in priority order. Shared pure rules, the database tables and the `Thumbnail` component are built in Foundational because every story uses them.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1 every video shows a real thumbnail, US2 creator adds, replaces or removes, US3 owner image and frame moment, US4 image rules and honest failures, US5 checklist item
- Before writing Next.js code read the relevant guides in `node_modules/next/dist/docs/01-app/` (route handlers, server actions and `FormData`, `next/image` remote patterns, `cacheComponents`), as `AGENTS.md` requires.
- Colours, sizes and spacing come from Tailwind tokens (`docs/design-tokens.json`); coral is a fill, never small text (use `coral-text`). Every control is at least 44 px tall and keyboard operable.
- Only code in `src/lib/thumbnails/store.ts` and `reads.ts` (and the learner reads in `src/lib/content/`) queries the new tables (constitution XI).
- Messages are kind and plain. Never show a raw error.

## Phase 1: Setup

- [X] T001 Read the Next.js guides listed above and note anything that differs from habit (for example how `FormData` reaches a server action and how a route handler sets `Cache-Control`) at the top of `specs/013-video-thumbnails/research.md` under a short "Next.js notes" heading.
- [X] T002 [P] Add `ownerThumbnailsPath = () => "/owner/thumbnails"` to `src/lib/routes.ts` and a creator-free helper `thumbnailFramePath(videoId, moment, version)` returning `/api/thumbnails/<videoId>/frame?t=<moment>&v=<version>`.

---

## Phase 2: Foundational (blocks every story)

**Purpose**: the tables, the pure rules, the frame address and the one component.

- [X] T003 Add to `prisma/schema.prisma`: enums `ThumbnailSlot` (`CREATOR`, `OWNER`, `WAITING`) and `ThumbnailEventKind` (`ADDED`, `REPLACED`, `REMOVED`, `MOMENT_SET`, `APPROVED`, `DECLINED`); model `VideoThumbnail` (id cuid; videoId with `onDelete: Cascade`; slot; url; contentType; bytes Int "1 to 2,097,152 (checked in code)"; width Int "at least 1280 (checked in code)"; height Int "at least 720; width / height within 1% of 16:9 (checked in code)"; addedById String? with `onDelete: SetNull`; addedByLabel String "never empty"; createdAt; `@@unique([videoId, slot])`; `@@index([videoId])`); model `ThumbnailEvent` (id; videoId cascade; kind; slot?; momentSeconds Int? "0 to the video's length (checked in code)"; actorId? SetNull; actorLabel "never empty"; note String? "required (not blank) for DECLINED, at most 500 characters (checked in code)"; createdAt; `@@index([videoId, createdAt])`); and on `Video`: `thumbnailMoment Int?` ("whole seconds, 0 to durationSeconds; null means the default moment"), `thumbnailVersion Int @default(0)`, relations `thumbnails` and `thumbnailEvents`. Comment every field like the rest of the schema.
- [X] T004 Create the migration with `npx prisma migrate dev --name video_thumbnails`, then a follow-up migration `..._thumbnail_events_append_only` that adds the trigger refusing `UPDATE` and direct `DELETE` on `ThumbnailEvent`, copying the pattern of `VideoStatusEvent` (see `tests/unit/migration-append-only.test.ts` and extend it for the new table). Run `npx prisma generate`.
- [X] T005 [P] Write `src/lib/thumbnails/image-info.ts`: `readImageSize(bytes): { width; height } | null` reading PNG `IHDR`, JPEG start-of-frame (skipping other segments), WebP `VP8 `, `VP8L`, `VP8X`; returns null for truncated or unknown data and never throws (research R2).
- [X] T006 [P] Write `src/lib/thumbnails/rules.ts` exactly as in `contracts/thumbnail-rules.md`: constants (`MAX_BYTES = 2 * 1024 * 1024`, `MIN_WIDTH = 1280`, `MIN_HEIGHT = 720`, ratio 16/9 with tolerance 0.01, `NOTE_MAX = 500`), `checkThumbnailImage` (refusal order empty, size, type, unreadable, small, ratio, with the exact messages in the contract; reuse `sniffImage` from `src/lib/creator/host-rules.ts`), `defaultMoment`, `checkMoment`, `effectiveMoment`, and `resolveThumbnail` (creator, then owner, then frame, then `none`).
- [X] T007 [P] Write tests `tests/unit/thumbnails/image-info.test.ts` and `tests/unit/thumbnails/rules.test.ts` from the "Contract tests" list in `contracts/thumbnail-rules.md` (hand-built tiny files; the edge sizes 1279×720, 1280×719, 1280×720, 1920×1080, 1920×1000, 1920×1089; a `.jpg` name with text bytes; all eight resolver combinations; `defaultMoment` for 1, 2, 8, 60, 1800 seconds; `checkMoment` at 0, the length, one over and a decimal).
- [X] T008 [P] In `src/lib/billing/playback.ts` add `signFrameToken(playbackId, { time, width, fit_mode }, lifetimeSeconds, now)` (audience `t`, the three parameters as claims, RS256 as the other tokens) and write `src/lib/thumbnails/frame-url.ts` (server-only): `frameUrl({ playbackId, access/signed, moment, durationSeconds })` returning `https://image.mux.com/<playbackId>/thumbnail.jpg?time=<t>&width=640&fit_mode=smartcrop` plus `&token=` for signed videos, or null when there is no Mux playback id or no signing key for a signed video. Add tests `tests/unit/thumbnails/frame-url.test.ts` (free, signed, no id, no key, development sample clip).
- [X] T009 [P] Move the tinted placeholder box out of `src/components/library/VideoCard.tsx` into `src/components/thumbnails/PlaceholderCard.tsx` (no "[Thumbnail]" text; `aria-hidden`; keeps the alternating tone from the `tone` prop) and write `src/components/thumbnails/Thumbnail.tsx` per `contracts/routes-and-screens.md`: client component, fixed `aspect-video` rounded box, `next/image` with `fill`, `object-cover` and `sizes` for kind `creator` or `owner`, plain `<img loading="lazy" decoding="async">` for `frame`, placeholder at once for `none`, `onError` swaps to the placeholder in the same box, `alt` is the video title, children (the pills) stay on top.
- [X] T010 [P] Write `tests/unit/thumbnails/Thumbnail.test.tsx`: each kind renders the right element; `none` renders the placeholder; firing `error` on the image shows the placeholder in the same box with the same `aspect-video` class; alt text is the title; no broken image is left in the tree.

**Checkpoint**: rules, tables and the component exist; stories can start.

---

## Phase 3: User Story 1 - Every video shows a real thumbnail everywhere (Priority: P1) 🎯 MVP

**Goal**: one resolved thumbnail for every video in every place, never empty, locked videos included.

**Independent Test**: with no image uploaded, the Library, a host page, Up next, the player poster, the creator list and the owner queue all show a frame (or the placeholder card when no processed video exists). Insert a creator image on one video and an owner image on another by hand and confirm each shows the right one (quickstart steps 1 and 7).

- [X] T011 [US1] Write `src/lib/thumbnails/reads.ts` (server-only): `thumbnailInputs` for Approved videos only, using `approvedOnly` from `src/lib/content/index.ts`: returns for each video the `CREATOR` and `OWNER` urls (never `WAITING`), `thumbnailMoment`, `thumbnailVersion`, `durationSeconds`, `playbackId`, and `access`.
- [X] T012 [US1] In `src/lib/content/index.ts` extend the `withHost` include and `src/lib/content/mappers.ts` (`toVideo`, `VideoRow`) so learner videos carry a `thumbnail` (`{ kind, src } | { kind: "none" }`) resolved with `resolveThumbnail`, using `thumbnailFramePath` for frames. Keep `Video` from `schema.ts` valid for file content: add `thumbnail` as an optional field on the learner type only.
- [X] T013 [US1] Carry `thumbnail` through `src/lib/content/library.ts` (`toLibraryVideos`) and `src/lib/content/search.ts` (`LibraryVideo.thumbnail`) so the Library, Up next (`getUpNext`) and host video lists get it with no extra query.
- [X] T014 [P] [US1] Render `<Thumbnail>` in `src/components/library/VideoCard.tsx` (keep the "Full access" and stage pills over the picture, 16:9, no shift) and update `tests/unit/VideoCard.test.tsx` and `tests/unit/LibraryBrowser.test.tsx` for the new markup.
- [X] T015 [P] [US1] Use `<Thumbnail>` in `src/components/watch/UpNext.tsx` and `src/components/host/HostVideoList.tsx` (check both for their own picture boxes) and update `tests/unit/UpNext.test.tsx`.
- [X] T016 [US1] Show the resolved thumbnail as the player's poster before it starts in `src/components/player/VideoPlayer.tsx` and `src/components/screens/WatchScreen.tsx` (pass the thumbnail from the watch page's learner read; a locked learner still sees it). Update `tests/unit/VideoPlayer.test.tsx`.
- [X] T017 [US1] Write the frame route `src/app/api/thumbnails/[videoId]/frame/route.ts` per `contracts/server-actions.md`: read the video with `approvedOnly` through a content read (add `getVideoForFrame(videoId)` in `src/lib/content/index.ts`), `404` for any other video, a missing one, no Mux id or no frame address (same answer for all), use `effectiveMoment` (ignore `t` outside the length), sign with a seven-day token, `302` with `Cache-Control: public, max-age=3600, s-maxage=86400`.
- [X] T018 [P] [US1] Write `tests/unit/thumbnails/frame-route.test.ts`: 302 for Approved free and signed videos; 404 for In review, Rejected, Draft, soft-deleted and unknown; `t` out of range falls back; no token in the 404 body. Extend `tests/unit/content-approved-only.test.ts` so thumbnail reads join its list of learner paths and never return a `WAITING` image.
- [X] T019 [US1] Creator and owner lists: in `src/lib/content/creator-reads.ts` (or `src/lib/creator/list.ts`) add the creator's own `CREATOR`, `OWNER` and `WAITING` urls, moment and version to each row, build the frame address inline with `frameUrl` (their videos are not Approved yet), and show `<Thumbnail>` in `src/components/creator/VideoTable.tsx`, the creator status page `src/app/(creator)/creator/videos/[id]/page.tsx` (current thumbnail card, read-only for now) and in `src/components/owner/QueueTable.tsx` plus the review page header (`src/lib/review/store.ts` detail and queue include the same fields).
- [X] T020 [P] [US1] Write `tests/unit/thumbnails/resolved-everywhere.test.ts`: the same video yields the same `kind` and `src` from the learner read, the creator row and the owner row (US1 scenario 6) when its status is Approved; locked videos keep their thumbnail.
- [X] T021 [US1] Delete any leftover "[Thumbnail]" text and hard-coded thumbnail boxes (search `Grep "\[Thumbnail\]"` and `aspect-video` in `src/`), and confirm only `Thumbnail`/`PlaceholderCard` draw a picture box.

**Checkpoint**: every video shows a real picture everywhere. This is the MVP.

---

## Phase 4: User Story 2 - Creator adds, replaces or removes their own image (Priority: P1)

**Goal**: creators manage their own image on the upload screen and the status page; on a live video the new image waits for an owner.

**Independent Test**: quickstart steps 2, 4 and 6 (creator part).

- [X] T022 [US2] Write `src/lib/thumbnails/file-store.ts` (server-only): `put({ videoId, bytes, ext, contentType })` to `video-thumbnails/<videoId>/<randomUUID>.<ext>` in the Vercel Blob store with `access: "public"`, `addRandomSuffix: false`, and `remove(url)`; returns null when `BLOB_READ_WRITE_TOKEN` is unset (same shape as `src/lib/creator/photo-store.ts`).
- [X] T023 [US2] Write `src/lib/thumbnails/store.ts` (the Prisma store; the only writer): `loadForCreator(actorId, videoId)` (video scoped to the creator's own host, soft-deleted excluded, null otherwise), `transaction(work)` with `upsertSlot`, `deleteSlot`, `bumpVersion`, `addEvent`, plus `latestDecline(videoId)` and `eventsFor(videoId)`.
- [X] T024 [US2] Write `src/lib/thumbnails/service.ts` `createThumbnailService({ store, files, now })` with the creator functions: `setCreatorThumbnail` (checks the image with `checkThumbnailImage`; Approved goes to `WAITING`, otherwise `CREATOR`; order: put file, database transaction with row, version and event `ADDED` or `REPLACED`, on failure delete the new file, then delete the old file and ignore a failure there), `removeCreatorThumbnail` (removes `CREATOR` and any `WAITING` at once, event `REMOVED`, no-op when none) and `cancelWaitingThumbnail`. A video that is not the creator's, or is soft-deleted, answers `not-found`; a paused creator is `not-allowed`; no Blob token is `not-set-up`. Wire it in `src/lib/thumbnails/instance.ts`.
- [X] T025 [P] [US2] Write `src/lib/thumbnails/messages.ts` mapping each failure reason (`not-found`, `not-allowed`, `not-set-up`, `invalid`, `failed`) to a kind message in the voice of `src/lib/creator/messages.ts`, and `src/lib/thumbnails/actions.ts` creator actions per `contracts/server-actions.md` (`setCreatorThumbnail` taking `FormData { videoId, image }`, `removeCreatorThumbnail`, `cancelWaitingThumbnail`), each calling `requireCreator`, validating with zod, never returning a Mux id or token.
- [X] T026 [P] [US2] Write `tests/unit/thumbnails/service-creator.test.ts` with an in-memory store and fake files: add, replace (old file deleted only after the new row is written), remove falls back (resolver shows owner image or frame), Approved video goes to `WAITING` and the learner read still returns the old picture, remove on a live video applies at once, storage failure at each step leaves the old picture and no half-written row, one event per change, a newer waiting image replaces the older one and deletes its file.
- [X] T027 [P] [US2] Write `tests/unit/thumbnails/permissions.test.ts`: a creator calling every creator action with another creator's video gets `not-found` and nothing changes; a learner and nobody are refused; a paused creator is refused; an owner calling a creator action is refused (follow `tests/unit/creator-scope.test.ts`). Add the new files to the allow-lists in `tests/unit/dal-boundary.test.ts` and `tests/unit/roles-panels.test.ts` where they apply.
- [X] T028 [US2] Write `src/components/thumbnails/ThumbnailField.tsx` (client) per `contracts/routes-and-screens.md` and the two designs: labelled file input (`accept="image/jpeg,image/png,image/webp"`), preview in a 16:9 box with a "Preview" pill and the file's name, size and dimensions, Replace and Remove buttons, rules list, the line "No image? We'll use a frame from your video, so it's never empty.", cancel without saving, kind messages in a `role="alert"` region, a "Waiting for review" pill and the line "Learners keep seeing the current thumbnail until Instik approves your new image." on a live video, and the owner's decline note when there is one. Uses `checkThumbnailImage` in the browser (reads the picture size with `createImageBitmap` or an `Image`).
- [X] T029 [P] [US2] Write `tests/unit/thumbnails/ThumbnailField.test.tsx`: choosing a valid file shows the preview and saves nothing; each refusal message appears and the old picture stays; cancel clears; Replace and Remove call the actions; the waiting state and decline note render; labels and 44 px targets (`min-h-11`).
- [X] T030 [US2] Add the Thumbnail section to the upload screen `src/components/creator/UploadForm.tsx` and `src/app/(creator)/creator/upload/page.tsx` per `CreatorUpload.dc.html`: the chosen file stays in the form with its preview and is saved right after the draft exists (first draft save, upload start or submit, whichever comes first) through `setCreatorThumbnail`; a failure shows the message beside the field and never blocks submit (research R11).
- [X] T031 [US2] Replace the read-only card on `src/app/(creator)/creator/videos/[id]/page.tsx` with the editable Thumbnail card per `CreatorVideo.dc.html` ("Shown to learners" beside "Your new image / Waiting for review", Replace, Remove, "Save image" and "Cancel" for a chosen file), loading rows through the creator's own scoped read, and show the latest decline note.
- [X] T032 [US2] Merge thumbnail events into the creator history: extend `src/lib/creator/list.ts` (`HistoryItem`) and `src/components/creator/HistoryList.tsx` so entries such as "Thumbnail added", "Thumbnail replaced", "Thumbnail removed", "Thumbnail approved" and "Thumbnail declined" (with the note) appear by time next to status entries, labelled "You" or "Instik"; add a test in `tests/unit/creator/` (FR-015).

**Checkpoint**: creators fully manage their image; live videos wait for approval (approval itself comes in US3).

---

## Phase 5: User Story 3 - Owner adds an image and picks the automatic moment (Priority: P2)

**Goal**: owners add an image and pick the frame moment during review, and approve or decline a waiting image on a live video.

**Independent Test**: quickstart steps 5 and 6 (owner part).

- [X] T033 [US3] Extend `src/lib/thumbnails/store.ts` and `service.ts` with owner functions: `setOwnerThumbnail` (only for videos In review or in Changes requested; slot `OWNER`, same file order as T024), `removeOwnerThumbnail`, `setFrameMoment` (`checkMoment` against the video's length; `not-ready` without a length; null clears; event `MOMENT_SET`), `approveWaitingThumbnail` (one transaction: the `WAITING` row becomes `CREATOR`, the old `CREATOR` row is deleted, version +1, event `APPROVED`; old file deleted after commit; `not-found` when nothing is waiting), `declineWaitingThumbnail` (note 1 to 500 characters trimmed; deletes `WAITING`, event `DECLINED` with the note; file deleted after commit) and `listWaiting()` for the owner page. Every write bumps `thumbnailVersion` where the picture can change.
- [X] T034 [US3] Add the owner actions to `src/lib/thumbnails/actions.ts` (`setOwnerThumbnail`, `removeOwnerThumbnail`, `setFrameMoment`, `approveWaitingThumbnail`, `declineWaitingThumbnail`), each with `requireOwner` and zod, plus `revalidatePath` for the owner and creator pages.
- [X] T035 [P] [US3] Write `tests/unit/thumbnails/service-owner.test.ts`: owner image shows when there is no creator image and is hidden behind a creator image; removing it falls back; moment inside and outside the length (refused with the kind message), cleared moment uses the default, moment kept after a new version only when inside the new length; approve replaces the creator image and deletes the old file; decline without a note is refused; decline with a note deletes the waiting image and the creator sees the note; approve with nothing waiting is `not-found`; each change writes one event.
- [X] T036 [P] [US3] Extend `tests/unit/thumbnails/permissions.test.ts`: a creator, a learner and nobody are refused by every owner action.
- [X] T037 [US3] Write `src/components/thumbnails/OwnerThumbnailControls.tsx` per `contracts/routes-and-screens.md`: the owner image picker and preview (reuse `ThumbnailField`'s file logic), the frame moment (labelled number input in whole seconds, "Show this frame" loading a server-built frame address, "Use the default"), the saved moment and the default both shown, and `SaveStatus` from `src/components/owner/`. Mount it in `src/components/owner/ReviewWorkspace.tsx` and `src/app/(panel)/owner/review/[id]/page.tsx` (the page builds the preview frame address with `frameUrl` and the preview token).
- [X] T038 [US3] Add the owner Thumbnails page `src/app/(panel)/owner/thumbnails/page.tsx` (`requireOwner`): live videos with a waiting image, the current thumbnail beside the waiting one, "Approve" and "Decline" (the note is required), with an empty state in the voice "Nothing waiting. Every thumbnail is up to date."; add "Thumbnails" with a count to `src/components/owner/OwnerNav.tsx` (current-page rule in its own `isCurrent`, update `tests/unit/OwnerNav.test.tsx`) and the count to `src/components/owner/QueueCounts.tsx` and `src/lib/review/service.ts` `getQueue`.
- [X] T039 [US3] Merge thumbnail events into the owner history: extend `src/components/owner/ReviewHistory.tsx` and the review store `detail` so the review page and the Thumbnails page list each change with who and when (FR-015), and add the matching test in `tests/unit/review/`.
- [X] T040 [P] [US3] Add tests `tests/unit/thumbnails/OwnerControls.test.tsx` and `tests/unit/thumbnails/waiting-page.test.tsx` (empty state, approve and decline buttons, required note, 44 px targets, keyboard order).
- [X] T041 [US3] Record the owner Thumbnails page and the review controls in `docs/design/README.md` (screen, route and "spec 013"), as constitution VI requires for owner-only utility screens.

**Checkpoint**: owners control the second and third choices and the live-video approval.

---

## Phase 6: User Story 4 - Image rules and honest failures (Priority: P2)

**Goal**: every bad image is refused kindly with the old picture kept; every failed load shows the placeholder without layout movement.

**Independent Test**: quickstart steps 3 and 8.

- [X] T042 [US4] Server-side double check: make `setCreatorThumbnail` and `setOwnerThumbnail` run `checkThumbnailImage` on the received bytes before any storage call and return the refusal message untouched (never trust the browser result); a test `tests/unit/thumbnails/refusals.test.ts` runs all six refusals through both actions and asserts the old picture, rows and files are unchanged.
- [X] T043 [P] [US4] Test "upload fails halfway" and "two uploads at once" in `tests/unit/thumbnails/service-creator.test.ts` (or `service-owner.test.ts`): storage error leaves the old picture; the last saved wins and no half-saved image is ever readable.
- [X] T044 [P] [US4] Test the no-movement promise in `tests/unit/thumbnails/Thumbnail.test.tsx` and `VideoCard.test.tsx`: the outer box keeps `aspect-video` before load, after load and after an error, and the image fills it (`object-cover`, `absolute`/`fill`).
- [X] T045 [US4] Handle the unprocessed video: a video with no playback id or length yet resolves to `none` and shows the placeholder card until a frame or an image exists; add a case to `tests/unit/thumbnails/resolved-everywhere.test.ts`, and check a rejected or paused video's images stay stored but are not read by any learner path (`tests/unit/content-approved-only.test.ts`).

---

## Phase 7: User Story 5 - Creator checklist asks for a clear picture (Priority: P3)

**Goal**: one new checklist item, still all required.

**Independent Test**: open the upload screen: six items; submit stays blocked until the new one is ticked.

- [X] T046 [US5] In `src/lib/creator/rules.ts` add the sixth item to `CHECKLIST_ITEMS` between "No background music with lyrics." and the terms line, with the wording from the design: "My thumbnail, if I add one, shows me or the scene, with no large text." Update the doc comment above it ("The five items" becomes "The six items").
- [X] T047 [P] [US5] Update the existing tests that count or list the five items (search `Grep "CHECKLIST_ITEMS|five items|toHaveLength\(5\)"` in `tests/` and `src/`), including the `z.array(z.boolean()).length(CHECKLIST_ITEMS.length)` check in `src/lib/creator/actions.ts`, and add a test that submit with five of six ticked is refused with the usual kind message and with six passes.
- [X] T048 [P] [US5] Check `src/components/creator/Checklist.tsx` renders the six items in order with labelled 20 px checkboxes inside 44 px rows, and update its test.

---

## Final Phase: Polish and cross-cutting

- [X] T049 [P] Confirm `docs/product.md` still matches what was built (screens 10, 12 and 14, content model), and add the sentence about the owner Thumbnails page if it is missing.
- [X] T050 Run `npx eslint .`, `npx tsc --noEmit` (run `npx next typegen` first if `.next/dev/types` is stale) and `npx vitest run`; fix everything.
- [X] T051 Run `npm run build` and fix any prerender error (session reads stay behind `Suspense`; the Library and host pages must still prerender).
- [ ] T052 Browser check at 375 px and 1280 px following `quickstart.md` steps 1 to 10 (signed-out Library with a locked video, the upload screen, the status page, the owner pages, blocked image host). Note that resizing the window does not change the viewport in this setup; use same-origin iframes of fixed width, as in spec 012.
- [X] T053 Confirm with a real signed Mux video that the frame loads (quickstart step 5); if it does not, correct the token claims in `src/lib/thumbnails/frame-url.ts` and `signFrameToken` and record the result in `research.md` R5.
- [X] T054 Tick every box in this file, then tell the user what was verified and what was not (for example a missing Mux signing key or Blob token in the environment). Do not commit unless asked.

---

## Dependencies and order

- Setup (T001, T002) then Foundational (T003 to T010). T003 then T004 in order; T005 to T010 are independent of each other once the schema is generated (T005 to T010 do not need the database).
- **US1** needs Foundational. **US2** needs Foundational and T019's read shape (creator rows). **US3** needs US2's store and service (T022 to T024). **US4** tests need US2 and US3 services. **US5** needs only `rules.ts` and can run any time after Foundational.
- Suggested order: Foundational, US1 (ships a visible result), US5 (small), US2, US3, US4, Polish.

## Parallel examples

- Foundational: T005, T006, T007, T008, T009 and T010 together (different files).
- US1: T014 and T015 together after T013; T018 and T020 together with their implementations.
- US2: T025, T026, T027 and T029 together once T024 and T028 exist.
- US3: T035, T036 and T040 together after T033 and T037.

## Implementation strategy

1. **MVP**: Setup, Foundational and US1. Every video shows a real picture (an automatic frame) with no uploads at all. Stop and check quickstart steps 1 and 7.
2. Add US5 (one item), then US2 so creators bring their own images, then US3 for the owner and live-video approval, then US4 hardening and tests.
3. Polish last. After each phase run the tests of that phase and the earlier ones.
