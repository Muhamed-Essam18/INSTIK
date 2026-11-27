# Contract: Thumbnail rules (pure functions)

All in `src/lib/thumbnails/rules.ts` and `image-info.ts`. No database, no network, no storage. These are what the tests pin down.

## Constants

```ts
const MAX_BYTES = 2 * 1024 * 1024;
const MIN_WIDTH = 1280;
const MIN_HEIGHT = 720;
const RATIO = 16 / 9;
const RATIO_TOLERANCE = 0.01;      // either way
const DEFAULT_MOMENT_FRACTION = 0.25;
const NOTE_MAX = 500;
```

## readImageSize(bytes)

`readImageSize(bytes: Uint8Array): { width: number; height: number } | null`. Reads the header of a PNG (`IHDR`), JPEG (start-of-frame segment,
skipping other segments) or WebP (`VP8 `, `VP8L`, `VP8X`). Returns null for anything truncated or unreadable. Never throws.

## checkThumbnailImage(bytes)

Order of checks, each with its own refusal (the first that fails is returned):

| # | Check | reason | Message (kind, plain) |
|---|---|---|---|
| 1 | empty file | `empty` | "That file is empty. Please choose a picture." |
| 2 | more than 2,097,152 bytes | `size` | "That picture is over 2 MB. Please choose a smaller one." |
| 3 | `sniffImage` is not JPEG, PNG or WebP | `type` | "Please choose a JPEG, PNG or WebP picture." |
| 4 | `readImageSize` is null | `unreadable` | "We couldn't read that picture. Please try another file." |
| 5 | width < 1280 or height < 720 | `small` | "That picture is too small. It needs to be at least 1280 by 720 pixels." |
| 6 | ratio outside 16:9 ± 1% | `ratio` | "That picture isn't 16:9. Please use a widescreen picture, like 1920 by 1080." |

Returns `{ ok: true, ext, contentType, width, height, bytes }` or `{ ok: false, reason, message }`. The browser runs the same function on the
chosen file before showing the preview, so the messages match.

## defaultMoment(durationSeconds) and checkMoment(value, durationSeconds)

- `defaultMoment(d)` = `clamp(round(d * 0.25), 1, max(1, d - 1))`; for `d <= 1` it is 0. Never the very first second for any video longer than 1 s.
- `checkMoment(value, d)`: `value` must be a whole number, `0 <= value <= d`; otherwise `{ ok: false, message: "Pick a moment inside the video (0 to <d> seconds)." }`.
- `effectiveMoment(moment | null, d)`: the owner's moment when it is still inside `d`, else `defaultMoment(d)`.

## resolveThumbnail(input)

```ts
type ResolveInput = {
  creator: { url: string } | null;   // slot CREATOR only; WAITING is never passed in
  owner: { url: string } | null;     // slot OWNER
  frame: { src: string } | null;     // null when the video has no usable playback id or duration yet
  version: number;
};
type Resolved =
  | { kind: "creator" | "owner"; src: string }
  | { kind: "frame"; src: string }
  | { kind: "none" };                // rendered as the calm placeholder card
```

Order: `creator` → `owner` → `frame` → `none`. The learner entry point is only ever given rows read through `approvedOnly`.

## Frame address

- Learner contexts: `/api/thumbnails/<videoId>/frame?t=<effective moment>&v=<version>`.
- Creator and owner contexts: `https://image.mux.com/<playbackId>/thumbnail.jpg?time=<t>&width=640&fit_mode=smartcrop`, with `&token=<jwt>` when the video
  is signed (`aud: "t"`, claims `time`, `width`, `fit_mode`).

## Contract tests

- Each refusal row above with a hand-built tiny file (bytes only, no real picture needed).
- 1279×720, 1280×719, 1280×720 (ok), 1920×1080 (ok), 1920×1000 (ratio), 1920×1089 (inside tolerance) edge cases.
- A file named `.jpg` whose bytes are not an image is refused as `type`.
- `resolveThumbnail` for all eight combinations of creator, owner and frame; a waiting image can never be passed in.
- `defaultMoment` for 1, 2, 8, 60 and 1800 seconds; `checkMoment` at 0, the length, one over and a decimal.
