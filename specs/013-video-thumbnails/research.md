# Research: Video Thumbnails

## Next.js notes (read before coding, T001)

- Route handler `params` is a `Promise`: `export async function GET(req, ctx: RouteContext<'/api/thumbnails/[videoId]/frame'>) { const { videoId } = await ctx.params }`.
- Set `Cache-Control` on the returned `Response` (`new Response(null, { status: 302, headers: { Location, "Cache-Control": ... } })`).
- `FormData` reaches a server action as its argument; files are `File` objects (`await file.arrayBuffer()`); the 3 MB body limit is set in `next.config.ts`.
- `next/image` remote hosts need `images.remotePatterns` (the Blob host is already allowed); `fill` needs a positioned parent.
- With `cacheComponents: true`, session reads stay behind `Suspense` (as other pages do).

No `NEEDS CLARIFICATION` remained after the spec. These are the decisions the plan rests on.

## R1. One resolver, one component

**Decision**: `resolveThumbnail({ creatorImage, ownerImage, frame })` in `src/lib/thumbnails/rules.ts` returns
`{ kind: "creator" | "owner", src }`, `{ kind: "frame", src }` or `{ kind: "none" }`. Every screen renders `<Thumbnail>`; none picks a
picture itself. A waiting image is never an input to the learner resolver.
**Why**: FR-001 and US1 scenario 6 ask for the same picture everywhere; one function makes that true by construction.
**Alternatives**: resolving in each screen (drifts, as the old placeholders did); storing the chosen picture on the video (a second truth
that goes stale when an image is removed; the spec's "Resolved thumbnail" entity says never stored).

## R2. Reading image size without a new dependency

**Decision**: `image-info.ts` reads width and height from the first bytes: PNG `IHDR`; JPEG start-of-frame markers (skipping other segments);
WebP `VP8 `, `VP8L` and `VP8X`. `sniffImage` (existing, in `host-rules.ts`) still decides the type. Anything unreadable is refused as
"not a picture we can read". Animated PNG and WebP are accepted as files but only their first size is read; animation is not shown
(`<img>` of a still frame is what the card uses), and the spec leaves animated previews out.
**Why**: constitution VII needs a stated reason for a new dependency (`sharp` is large and native). Header reading is about 60 lines and
easy to test with tiny hand-built files.
**Alternatives**: `sharp` (heavy, build and deploy risk); trusting the browser's reported size (not authoritative: FR-006 says check the real content).
Both sides check: the browser reads the size first for an instant kind message, the server repeats it.

## R3. The 16:9 and size rule

**Decision**: accept when `width >= 1280`, `height >= 720` and `abs(width / height - 16 / 9) <= (16 / 9) * 0.01`. Refusal order: empty or
over 2 MB, then type, then unreadable, then too small, then wrong ratio, each with its own message (contract `thumbnail-rules.md`).
**Why**: matches FR-006 and the assumption (1% tolerance, small sizes refused even with the right ratio). A 1280×720 image is the lower
bound, so a card never upscales it much (cards are at most about 400 px wide).

## R4. Where files live

**Decision**: the existing public Vercel Blob store, `video-thumbnails/<video id>/<random uuid>.<ext>`, `access: "public"`, random name,
no overwrite in place. Store the new file, then write the database, then delete the old file (the order `host-service` uses), so any
failure leaves the old thumbnail in place (FR-009, edge case "upload fails halfway").
**Why**: already configured, already allowed in `next.config.ts` for `next/image`, and public because a thumbnail is shown to everyone.
A waiting image is in the same public store; it is unguessable (random name) and never linked from a learner page. This is the same
exposure level as a host photo and is acceptable for an image the creator meant to publish; recorded as a known trade-off.
**Alternatives**: private blobs with signed reads (more moving parts for an image that goes public on approval); storing bytes in Postgres
(bloats the database, no CDN).

## R5. The automatic frame from Mux

**Decision**: `https://image.mux.com/<playback id>/thumbnail.jpg?time=<s>&width=640&fit_mode=smartcrop`. For signed videos the token's
claims carry the same `time`, `width` and `fit_mode` (Mux checks parameters of signed thumbnails against the token), audience `t`.
`playback.ts` gains `signFrameToken(playbackId, params, lifetime)`. Default moment: `round(duration * 0.25)`, at least 1 second and at most
`duration - 1`. An owner's moment must satisfy `0 <= moment <= duration` (whole seconds).
**Why**: Mux makes the frame on demand (SC-004 holds without a job). The quarter mark avoids black and title frames (assumption).
**Confirmed 2026-11-27**: a real signed Mux video (the Library's first video) answered 200 `image/jpeg` for the address built by `frame-url.ts` with a token carrying `aud: t`, `time`, `width` and `fit_mode`; the claim names are right.
**Risk (now closed)**: the exact claim names for signed thumbnails must be confirmed against a real signed asset. Quickstart step 5 does this with a
real upload, and `frame-url.ts` has one function so a fix is local.
**Alternatives**: generating frames ourselves (needs ffmpeg, which Vercel functions do not have); asking Mux for a public second playback
policy (would expose full video).

## R6. How lists get a frame for locked videos

**Decision**: for learner contexts a frame is addressed as `/api/thumbnails/<video id>/frame?t=<moment>&v=<version>`. The route handler
reads the video with `approvedOnly` (404 otherwise, same answer as a missing video), builds the Mux URL (signing on the server with a seven-day
token), and answers `302` with `Cache-Control: public, max-age=3600, s-maxage=86400`. The `v` and `t` parameters make a changed moment or
version a different address, so a caller never sees a stale frame. Creator and owner pages are dynamic and signed-in, so they build the
frame address inline with `frame-url.ts` (needed too because their videos are not Approved yet).
**Why**: a signed URL cannot live in a list that more than one person sees, tokens expire, and signed-out visitors still must see
locked videos' frames (FR-010). The redirect also keeps the playback id and signing key off the page.
**Alternatives**: sign per card at render time (a cached or shared page then holds an expiring URL); making free videos public and
special-casing (two code paths for one rule).

## R7. Showing the picture and failing calmly

**Decision**: `<Thumbnail>` is a client component rendering a fixed `aspect-video` box. Uploaded images use `next/image` (Blob host already
allowed) with a `sizes` hint so a phone gets a small file from the 1280-wide original. Frames use a plain `<img>` (the redirect target is
Mux's own CDN image). `onError` swaps in `PlaceholderCard` inside the same box; `alt` is the video title. Because the box is
fixed, nothing moves (FR-013, SC-006). The placeholder card is the existing tinted box, moved out of `VideoCard`, with no "[Thumbnail]" text.
**Why**: a client `onError` is the only way to catch a failed image. Server code cannot know.
**Alternatives**: a server-side HEAD check per image (slow and still races).

## R8. Waiting images on live videos

**Decision**: a creator's image on an Approved video is stored in the `WAITING` slot, one per video (a new one replaces it and its file is
deleted). The learner resolver never reads that slot. On approve, in one transaction: the old `CREATOR` row is replaced by the waiting
row (slot changed to `CREATOR`), the version is bumped and an `APPROVED` event is written; the old file is deleted after commit. On
decline: the waiting row is deleted, a `DECLINED` event with the required note is written, the file is deleted after commit. Removing a
creator image on a live video removes the `CREATOR` row at once (and any waiting row).
**Why**: FR-017. A separate slot means the "never shown to learners" rule is structural, not a flag someone forgets to check.
**Alternatives**: a `pending` boolean on the image (every read must remember to filter it).

## R9. Where owners act

**Decision**: the review page (In review and Changes requested) gets an owner thumbnail section (image, moment with live frame preview). A new
owner page `/owner/thumbnails` lists live videos with a waiting image and offers approve and decline; the owner nav gets a "Thumbnails"
link with a count, and the review queue counts include waiting images. Both are owner-only utility screens (VI v2.1.0), built from existing
owner components, and recorded in `docs/design/README.md` when built.
**Why**: `ReviewStore.detail` refuses other statuses, and widening review for approved videos would blur the status path (VIII).
**Alternatives**: opening the review page for live videos in a limited mode (a second mode in an already large screen).

## R10. History

**Decision**: new append-only `ThumbnailEvent` (video, kind `ADDED | REPLACED | REMOVED | MOMENT_SET | APPROVED | DECLINED`, slot, actor id and
readable label, note, time), protected by a database trigger in a follow-up migration like `VideoStatusEvent`. `HistoryList` and
`ReviewHistory` merge status events and thumbnail events by time (FR-015).
**Why**: `VideoStatusEvent.toStatus` is required, so thumbnail changes cannot be rows there without lying about status.

## R11. Creator image on the upload screen before a draft exists

**Decision**: the chosen file is kept in the form with its preview. It is saved with the first draft save, upload start or submit (whichever
comes first) through the same action the status page uses, after the draft exists. Failures show the kind message beside the field and do not block
submit (the image is optional) unless the creator asks to retry.
**Why**: a video row (and its id, needed for the storage path and ownership check) is created on the first save, not on page open.
**Alternatives**: creating a draft the moment a file is chosen (creates empty drafts from curiosity).

## R12. Checklist item

**Decision**: add the sixth item with the wording in the approved design: "My thumbnail, if I add one, shows me or the scene, with no large
text." placed before the last item (the creator-terms line stays last), as in `CreatorUpload.dc.html`. `CHECKLIST_ITEMS.length` drives
the existing submit check.
**Why**: design fidelity (VI). The spec text was aligned to the design.
**Checked**: the ticks are form state in `UploadForm` sent with `submitVideo`; the database keeps only `checklistAcceptedAt` (a time), so no stored draft holds five ticks and no data migration is needed. The server action's `z.array(z.boolean()).length(CHECKLIST_ITEMS.length)` follows the constant.
