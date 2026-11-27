# Feature Specification: Video thumbnails

**Feature Branch**: `013-video-thumbnails`

**Created**: 2026-11-26

**Status**: Draft

**Input**: User description: "Video thumbnails. Every video always has a thumbnail, wherever it appears: the library, host pages, Up next, the creator and owner panels, and the player before it starts. A thumbnail is never empty. Priority: 1) an image the creator uploads (optional, on the upload screen and the video status page); 2) if the creator didn't upload one, an image the owner uploads during review (optional); 3) if neither uploaded one, an automatic frame taken from the video. The owner can pick the moment for the automatic frame; if nobody picks, a sensible default moment is used. Uploaded images: 16:9, at least 1280×720, JPEG, PNG or WebP, up to 2 MB. Show a preview before saving, and allow replacing or removing it (removing falls back to the next priority). Add to the creator checklist: thumbnails show the host or the scene, not large text. Locked (signed) videos still show their thumbnail. If an image fails to load, show the calm placeholder card instead of a broken image. Out of scope: animated previews."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Every video shows a real thumbnail everywhere (Priority: P1)

A learner browsing the Library, a host page, Up next or the player before it starts sees a picture for every video, never an empty box. Which picture is shown follows one rule: the creator's image, else the owner's image, else a frame taken from the video itself.

**Why this priority**: Without this rule a learner sees empty cards today, and everything else (uploads, picking a moment) only feeds it.

**Independent Test**: With no image uploaded for any video, open the Library, a host page, the player and Up next: every video shows a frame from itself. Then give one video a creator image and another an owner image and confirm each shows the right one.

**Acceptance Scenarios**:

1. **Given** a video with a creator image, **When** it appears anywhere, **Then** the creator's image is shown, even if the owner has also uploaded one.
2. **Given** a video with no creator image but an owner image, **When** it appears, **Then** the owner's image is shown.
3. **Given** a video with neither, **When** it appears, **Then** a frame taken from the video at the chosen moment is shown.
4. **Given** a video with neither image and no chosen moment, **When** it appears, **Then** a frame from the default moment is shown.
5. **Given** a video that needs full access (locked for this learner), **When** it appears in the Library, a host page, Up next or the player, **Then** its thumbnail is still shown.
6. **Given** any place a video appears (Library, host pages, Up next, creator panel lists and status page, owner review queue and review page, the player before it starts), **When** the page loads, **Then** the same thumbnail is shown for the same video in all of them.

---

### User Story 2 - Creator adds, replaces or removes their own image (Priority: P1)

A creator can add a thumbnail image when they upload a video and can add, replace or remove it later on the video's status page. They see a preview before saving. Removing it falls back to the owner's image or the automatic frame.

**Why this priority**: The creator knows best which picture shows the host or the scene; it is the top priority image.

**Independent Test**: On the upload screen add an image, see the preview, save; on the status page replace it, then remove it and confirm the video falls back to the next choice.

**Acceptance Scenarios**:

1. **Given** the upload screen, **When** the creator chooses a valid image, **Then** a preview in 16:9 appears before anything is saved, and they can cancel without saving.
2. **Given** a valid image previewed, **When** the creator saves, **Then** it becomes the video's creator image.
3. **Given** a video with a creator image, **When** the creator picks another valid image and saves, **Then** the new image replaces the old one.
4. **Given** a video with a creator image, **When** the creator removes it, **Then** the video shows the owner's image if there is one, otherwise the automatic frame.
5. **Given** the creator adds no image at all, **When** they submit the video, **Then** submitting still works (the image is optional).
6. **Given** a creator, **When** they look at any video that is not theirs, **Then** they can neither see nor change its images.
7. **Given** a live video, **When** the creator adds or replaces their image, **Then** they see it marked "Waiting for review" and learners keep seeing the current thumbnail until an owner approves it.
8. **Given** a live video with a waiting image, **When** an owner declines it with a note, **Then** the creator sees the note and the current thumbnail stays.

---

### User Story 3 - Owner adds an image and picks the automatic moment during review (Priority: P2)

While reviewing a video, the owner can upload a thumbnail image (used only if the creator did not give one), and can pick the moment of the video for the automatic frame. If nobody picks, a default moment is used.

**Why this priority**: It fills the gap for creators who upload nothing, but the automatic frame already guarantees a thumbnail.

**Independent Test**: In the review page, upload an owner image for a video with no creator image, then remove it and pick a moment; confirm the Library shows the owner image first, then the chosen frame.

**Acceptance Scenarios**:

1. **Given** the review page, **When** the owner chooses a valid image, **Then** a preview appears before saving, and saving stores it as the owner image.
2. **Given** an owner image and no creator image, **When** the video appears, **Then** the owner image is shown.
3. **Given** the owner replaces or removes their image, **When** saved, **Then** the video shows the new image, or falls back to the automatic frame (or the creator image if one exists).
4. **Given** the review page of a video that is ready, **When** the owner picks a moment inside the video's length, **Then** they see the frame at that moment before saving and the automatic frame uses it afterwards.
5. **Given** the owner has not picked a moment, **When** the automatic frame is needed, **Then** a default moment is used.
6. **Given** a moment outside the video's length, **When** the owner tries to save it, **Then** it is refused with a kind message.
7. **Given** a live video with a creator image waiting for review, **When** the owner opens its review page, **Then** they see the waiting image next to the current thumbnail and can approve or decline it.

---

### User Story 4 - Image rules and honest failures (Priority: P2)

Uploaded images follow clear rules and every failure is calm. A bad image is refused with a plain message that says what to fix. A thumbnail that cannot load shows the calm placeholder card, never a broken-image icon.

**Why this priority**: It keeps the library tidy and the experience calm, but depends on the uploads existing.

**Independent Test**: Try a wrong size, wrong ratio, wrong type and oversized file and read each message; block an image's address and confirm the placeholder card appears.

**Acceptance Scenarios**:

1. **Given** an image smaller than 1280×720, **When** chosen, **Then** it is refused with a message that says the minimum size.
2. **Given** an image that is not 16:9 (within a small tolerance), **When** chosen, **Then** it is refused with a message that says it must be 16:9.
3. **Given** a file that is not JPEG, PNG or WebP, or is over 2 MB, **When** chosen, **Then** it is refused with a message that says the allowed types and size.
4. **Given** a file that claims to be an image but is not (wrong content for its type), **When** chosen, **Then** it is refused.
5. **Given** a thumbnail that fails to load for a learner, **When** the card shows, **Then** the calm placeholder card is shown in its place, with the same size, so the layout does not move.
6. **Given** a refused image, **When** the page shows the message, **Then** the previous thumbnail stays unchanged.

---

### User Story 5 - Creator checklist asks for a clear picture (Priority: P3)

The creator's "Before you submit" checklist gains one item: thumbnails show the host or the scene, not large text. Submitting still needs every item ticked.

**Why this priority**: Small guidance that keeps thumbnails on-brand; it changes nothing else.

**Independent Test**: Open the upload screen: the list has the new item, and submit stays blocked until it is ticked.

**Acceptance Scenarios**:

1. **Given** the upload screen, **When** it loads, **Then** the checklist shows the new item in addition to the existing items.
2. **Given** the new item unticked, **When** the creator submits, **Then** submit is refused with the same kind message as for any other unticked item.

---

### Edge Cases

- A creator replaces a waiting image with another before the owner looks: only the latest waiting image is kept.
- The video file is not processed yet (no automatic frame is possible): a calm placeholder card is shown until a frame or an image exists; it is replaced as soon as one does. A thumbnail is never a broken or empty box.
- The creator uploads a new version of the video: images stay; the automatic frame follows the current file, and the owner's chosen moment is kept if it is still inside the new length, otherwise the default moment is used.
- The creator removes their image while the owner has one: the owner's image appears.
- Both images exist and the owner removes theirs: nothing visible changes, because the creator's wins.
- Two uploads at once from the same creator or owner: the last saved one wins; no half-saved image is ever shown.
- An image upload fails halfway: the old thumbnail stays and a kind message says to try again.
- A video is rejected or paused: its images remain stored but are shown only where the video itself may be seen.
- A locked video's thumbnail must never reveal more of the video than a single still frame.
- Very small screens: thumbnails keep 16:9 and never overflow their card.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Every video MUST resolve to exactly one thumbnail wherever it appears (Library, host pages, Up next, the player before it starts, the creator panel and the owner panel), and the thumbnail MUST never be empty or a broken image.
- **FR-002**: The thumbnail MUST be chosen in this order: the creator's image; else the owner's image; else an automatic frame taken from the video.
- **FR-003**: Creators MUST be able to add an optional thumbnail image on the upload screen and add, replace or remove it on the video status page, for their own videos only.
- **FR-004**: Owners MUST be able to add, replace or remove an optional thumbnail image for any video during review, and to pick the moment for the automatic frame.
- **FR-005**: The moment for the automatic frame MUST be inside the video's length; when none is picked, a default moment MUST be used: about a quarter of the way in, never the very first second.
- **FR-006**: An uploaded image MUST be JPEG, PNG or WebP, at most 2 MB, 16:9 (within a tolerance of 1%) and at least 1280 by 720 pixels. The check MUST look at the file's real content, not only its name or declared type.
- **FR-007**: Before saving, the person MUST see a preview of the image as it will appear; they MUST be able to cancel without any change being saved.
- **FR-008**: Replacing or removing an image MUST take effect for learners at the next page they open; removing MUST fall back to the next choice in FR-002.
- **FR-009**: Each refusal (wrong size, ratio, type, size, unreadable file) MUST show a short, kind message saying what to fix, and MUST leave the existing thumbnail unchanged.
- **FR-010**: Locked (full-access) videos MUST show their thumbnail to everyone who can see the video card, including signed-out visitors and learners without full access.
- **FR-011**: If a thumbnail image cannot be loaded, the card MUST show the calm placeholder card of the same size instead of a broken image.
- **FR-012**: The creator's "Before you submit" checklist MUST include the item "My thumbnail, if I add one, shows me or the scene, with no large text." and submitting MUST need it ticked like the others.
- **FR-013**: Thumbnail images MUST be 16:9 wherever they are shown; cards and lists MUST not move when an image loads or fails.
- **FR-014**: A creator MUST NEVER see, replace or remove another creator's thumbnail images (constitution XI), and every change MUST be checked on the server.
- **FR-015**: Every thumbnail change (add, replace, remove, moment picked) MUST be recorded with who, when and what kind, so the owner can see it in the video's history.
- **FR-016**: Only videos that learners may see (Approved) MUST show their thumbnails to learners; a video that is not Approved MUST keep its thumbnail invisible to learners on every path (constitution VIII).
- **FR-017**: When a creator adds or replaces an image on a video that is already live (Approved), learners MUST keep seeing the current thumbnail until an owner approves the new image; an owner MUST be able to approve it (it then replaces the creator image) or decline it with a short note (the creator sees the note and the current thumbnail stays). Removing a creator image on a live video takes effect at once, because what it falls back to (the owner image or an automatic frame) is not creator-supplied.
- **FR-018**: Animated previews are out of scope.

### Key Entities *(include if feature involves data)*

- **Thumbnail image**: an optional picture for a video, in one of two kinds: creator image or owner image. Attributes: which video, which kind, who added it, when, and its checked size and type. At most one of each kind per video.
- **Automatic frame moment**: an optional second position inside a video, picked by an owner. When absent the default moment applies.
- **Resolved thumbnail**: the one picture shown for a video, worked out from the above and the video itself; never stored as a separate truth.
- **Waiting image**: a creator image added or replaced on a live video that has not yet been approved or declined by an owner. At most one per video; never shown to learners.
- **History entry**: the existing record of what happened to a video, extended with thumbnail changes (including approvals and declines).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In 100% of the places a video appears, the video shows a picture or the calm placeholder card; an empty box or broken-image icon is never seen.
- **SC-002**: A creator can add, preview and save a thumbnail in under one minute from the upload screen.
- **SC-003**: Every invalid image (too small, wrong ratio, wrong type, over 2 MB) is refused with a message that says what to fix, in 100% of tested cases, and the previous thumbnail is unchanged.
- **SC-004**: For a video with no uploaded image, a frame from the video appears in the Library within 5 seconds of the video becoming ready.
- **SC-005**: Replacing or removing an image shows the new result at the next page a learner opens, with no stale image after a reload.
- **SC-006**: Pages with thumbnails do not shift while images load or fail (no visible layout jump).
- **SC-007**: The creator checklist always shows the new item, and no video can be submitted without ticking it.
- **SC-008**: No creator can view or change another creator's thumbnail in any test of access.

## Assumptions

- The default automatic-frame moment is about a quarter of the way into the video, so it avoids black or title frames at the start.
- Only owners pick the automatic-frame moment; creators cannot.
- The creator's image beats the owner's image even when the owner's was added later; the owner's image is kept hidden behind it until the creator's is removed.
- Both images are optional; a video can be submitted without any.
- A creator may add or change their image while their video is a draft, uploading, processing, in review or has changes requested; the change shows to learners when the video is approved, as with the rest of the video. On a live video a new or replaced image waits for owner approval (FR-017); the owner can see waiting images from the review page. The owner's own images and moment changes apply at once.
- A rejected video's images are kept but never shown to learners.
- The 16:9 tolerance is 1% either way; sizes below 1280 by 720 are refused even when the ratio is right.
- The creator upload and video status designs now show the thumbnail field, preview, rules, the new checklist item and the "Waiting for review" state (added to `CreatorUpload.dc.html` and `CreatorVideo.dc.html`); the checklist wording follows the design. The owner review controls are an owner-only utility addition under constitution VI v2.1.0 and can be built from owner components, then recorded in `docs/design/README.md`.
- `docs/product.md` has been updated for thumbnails (screens 10, 12 and 14 and the content model), as constitution I requires.
- The video host already offers still frames at a given second and signed frames for locked videos; no new video host is needed. The existing calm placeholder card in the Library is the fallback card.
- Animated previews, cropping tools inside the product and thumbnails for hosts or languages are out of scope.
