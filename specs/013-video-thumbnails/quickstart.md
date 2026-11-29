# Quickstart: validating video thumbnails

Prerequisites: `npm install`, a development database with migrations applied (`npx prisma migrate dev`), `BLOB_READ_WRITE_TOKEN` set for steps that
upload a picture, and for steps 5 and 6 the Mux settings from spec 8 (`MUX_SIGNING_KEY_ID`, `MUX_SIGNING_PRIVATE_KEY`) plus one real processed video.
Without a Blob token the upload controls say "not set up" and the automatic frame still works.

## Automated

```text
npx vitest run tests/unit/thumbnails
npm run lint
npx tsc --noEmit
npm run build
```

Expected: all pass. The thumbnail tests cover the image checks (every refusal and the size and ratio edges), the resolver (all eight combinations),
the moment rule, the service (store-then-delete order, failures), permissions (a creator against another creator's video), the frame route
(Approved only), the `Thumbnail` fallbacks and the creator field.

## By hand (sign in as a creator, an owner and a learner; use 375 and 1280 px widths)

1. **Nothing uploaded**: open the Library, a host page, Up next on a watch page and the player before it starts. Every video shows a frame
   from itself, or the calm placeholder card when it has no processed video. No "[Thumbnail]" text, no broken-image icon. (US1, SC-001)
2. **Creator image on a draft**: on the upload screen choose a 1920×1080 JPEG. See the preview with the file's name and size. Save draft.
   Open the status page: it shows as the thumbnail. Tick the new checklist item and submit. (US2, US5)
3. **Refusals**: try a 1000×562 image, a 1920×1000 image, a GIF, a 3 MB file and a text file renamed `.jpg`. Each shows its own kind message and the
   previous picture stays. (US4, SC-003)
4. **Replace and remove**: replace it with another picture; then remove it. The video falls back to the owner's image, or to the frame. (US2)
5. **Owner image and moment**: on the review page add an owner image to a video with no creator image; see it in the review queue. Remove it,
   type 12 in "Frame at", press "Show this frame", save, and check the Library card (after approval) shows that second. Confirm the frame works for
   a signed video: if the frame does not load, check the token claims in `frame-url.ts` (research R5). (US3)
6. **Live video**: as the creator, replace the picture of an Approved video. The status page says "Waiting for review"; the Library still shows the
   old picture. As the owner, open `/owner/thumbnails`: decline once with a note (the creator sees it), then add again and approve; the Library now
   shows the new picture after reload. Removing a creator image on a live video applies at once. (FR-017, SC-005)
7. **Locked video**: sign out and open the Library: a Full access video shows its thumbnail. Open the watch page: the poster shows. (FR-010)
8. **Image fails to load**: in the browser tools block `*.public.blob.vercel-storage.com` and reload the Library. The cards show the placeholder card at
   the same size and nothing jumps. (FR-011, SC-006)
9. **Access**: as creator A, open `/creator/videos/<id of creator B's video>` and call the thumbnail actions with that id (tests do this): not found, no change. (SC-008)
10. **History**: the video's history on the status page and the review page lists each change with who and when. (FR-015)

## Done when

Every step behaves as written, the checklist in `checklists/requirements.md` is still all ticked, and `docs/design/README.md` lists the owner
Thumbnails page and the review controls.
