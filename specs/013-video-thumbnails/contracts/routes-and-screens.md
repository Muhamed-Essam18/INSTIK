# Contract: Routes and screens

| Route | Who | What changes | Design |
|---|---|---|---|
| `/creator/upload` | creator | New "Thumbnail" section (preview, replace, remove, rules, "No image? We'll use a frame from your video") and a sixth checklist item | `CreatorUpload.dc.html` |
| `/creator/videos/[id]` | creator | New "Thumbnail" card: what learners see now, the waiting image with "Waiting for review", replace, remove, an owner's decline note; history gains thumbnail entries | `CreatorVideo.dc.html` |
| `/creator/videos` | creator | Each row shows the video's thumbnail | none (small addition to an approved list; same card size rules) |
| `/owner` (review queue) and `/owner/waiting` | owner | Each row shows the thumbnail; the counts include "Thumbnails waiting" | owner utility |
| `/owner/review/[id]` | owner | New "Thumbnail" section: owner image (choose, preview, replace, remove), frame moment with the frame preview, current thumbnail, history entries | owner utility |
| `/owner/thumbnails` (new) | owner | Live videos with a waiting image: the current thumbnail beside the waiting one, Approve, Decline with a required note | owner utility (recorded in `docs/design/README.md` once built) |
| `/learn/<language>` (Library), host pages, Up next, watch page | everyone | `VideoCard`, `HostVideoList`, `UpNext` and the player poster use `<Thumbnail>` | existing designs; the card's picture slot is filled |
| `/api/thumbnails/<id>/frame` | everyone | the frame redirect (see `server-actions.md`) | not a screen |

Routes live in `src/lib/routes.ts`: add `ownerThumbnailsPath()` (`/owner/thumbnails`). `OwnerNav` gains "Thumbnails" after "Review queue",
and its current-page rule treats `/owner/thumbnails` as its own item.

## The Thumbnail component

`<Thumbnail video={...} sizes? priority? />` in `src/components/thumbnails/Thumbnail.tsx`.

- A fixed `aspect-video` box with the card's rounded corner, so the layout never changes.
- Resolved `kind: "creator" | "owner"` renders `next/image` with `fill`, `object-cover` and a `sizes` hint; `kind: "frame"` renders `<img>`;
  `kind: "none"` renders the placeholder card at once.
- `onError` on either image swaps in the placeholder card inside the same box. `alt` is the video title; the placeholder is `aria-hidden`
  with the title already in the card text.
- Locked videos: the "Full access" pill still sits over the picture, as in the Library design.
- No text is drawn into the box by us; the old "[Thumbnail]" label goes away.

## The creator field (`ThumbnailField`)

- A visible `<label>`ed file input (`accept="image/jpeg,image/png,image/webp"`) with a button of at least 44 px; keyboard operable.
- Choosing a file runs `checkThumbnailImage` in the browser. A refusal shows the kind message in a `role="alert"` region and keeps the old
  picture. A valid file shows the 16:9 preview with a "Preview" pill and the file's name, size and dimensions; nothing is saved until the
  creator saves (upload screen: with the draft or submit; status page: a "Save image" button next to "Cancel").
- "Replace image" opens the picker again; "Remove" asks for no confirmation (it is undoable by adding again) and falls back at once.
- On a live video the saved state reads "Waiting for review", with the calm line "Learners keep seeing the current thumbnail until Instik approves
  your new image."
- All colours, sizes and radii come from design tokens; the coral "Remove" text uses `coral-text` (contrast 4.5:1).

## The owner controls (`OwnerThumbnailControls`)

- Owner image: the same picker and preview as the creator field.
- Frame moment: a labelled number input in whole seconds (0 to the length), a "Show this frame" button that loads the frame for that second
  (a signed address built on the server for the review page) and a "Use the default" button. The saved moment and the default are both shown.
- Waiting image (Thumbnails page only): current thumbnail and the waiting image side by side, "Approve" and "Decline"; Decline needs a note.
- Built from the existing owner components (`SaveStatus`, buttons, `Field`); recorded in `docs/design/README.md`.
