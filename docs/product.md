# Instik — Product brief for the MVP

This is the single source of truth for what we are building. Where it conflicts with older notes, this file wins. Brand rules come from `brand-guide.pdf`; visual rules from `design-system.md` and `design-tokens.json`. The approved screens are in the Instik — MVP screens canvas (exported into `design/`).

## What Instik is

A comprehensible-input video platform for picking up languages. Learners watch videos grouped by stage with real native-speaker hosts, understand almost everything, and see every hour of watching counted toward a roadmap. Built for many languages; the first launch language is **Egyptian Arabic**.

Tagline: "Your scroll time, but it counts."

Audience: adults studying on their own, English interface. Not for children, exam prep or grammar drills.

## MVP screens (approved designs)

1. **Landing page**: hero, three pillars (Real people, At your level, Counted), how it works, the seven roadmap stages, waitlist for other languages, "Is this AI?" answer, final call to action.
2. **Onboarding**: choose a language (Egyptian Arabic available; others show "Join the waitlist"), self-pick stage (an optional listening check, never forced), choose usual minutes per day, create an account (Google or email magic link).
3. **Library**: "pick up where you left off", stage and topic filters, search, video cards. The list ends. No infinite scroll.
4. **Video player + interactive transcript**: the video with slow speed and back-5-seconds; transcript synced to playback; toggles for Arabic script, tashkeel, transliteration and English (the choice is remembered); tap a word for its meaning, transliteration and audio; host card; the optional فاهم؟ check (no score); Up next with autoplay OFF by default.
5. **Done for today**: shown when the learner reaches their usual minutes. Today's minutes, total hours, this week's rhythm, "See your roadmap", and a quiet "I have a bit more time". A calm daily goal bar ("Today · 12 of 20 min", from the same honest watch time, resetting at local midnight, never red) sits in the sidebar Hours card and under the phone top bar for signed-in learners.
6. **Hours, roadmap and rhythm**: the total hours counter, seven stages (1 to 7, each with a name and estimated hours) with the learner's current position, an 8-week rhythm calendar of days watched, add time outside Instik, session settings (minutes per day, reminders off by default, optional sound when an hour is added).
7. **Host page**: photo, name in Latin and Arabic, short story, topics, videos with this host.
8. **Pricing**: Free and Full access, monthly or yearly, FAQ. Prices are placeholders until decided.

The MVP started without any admin panel (content as files). That changed in November 2026: before production, Instik adds a **creator programme** with a creator panel and an owner panel (screens 9–16 below).

### Creator panel (invite only)

9. **Dashboard**: videos uploaded, in review, approved and with changes requested; this month's counted views, watch hours, unique learners and average completion; views per week; earnings (estimated this month, last month final, next payout); top videos with their فاهم؟ answers; requests from Instik (open requests are written by the owners and shown to every creator).
10. **Upload a video**: direct upload with progress, title, stage, topic, language, description, an optional thumbnail image (preview, replace, remove) and a pre-submit checklist that includes "My thumbnail, if I add one, shows me or the scene, with no large text." Creators do not write transcripts.
11. **My videos**: every video with its status, latest note from Instik and views.
12. **Video status**: the note from Instik, the full status history, upload a new version, and the thumbnail (what learners see now, add, replace or remove the creator's image, and a "Waiting for review" state when a new image on a live video has not been approved yet).

### Owner panel (Instik)

13. **Review queue**: oldest first, with counts.
14. **Review and transcript**: player, review checklist, stage set by Instik (free access follows from the video's place in its stage's order), thumbnail controls (an optional owner image, the moment for the automatic frame, and approve or decline a creator image waiting on a live video), the transcript editor, and Reject / Request changes / Approve and publish. A note is required for reject and changes; approve needs the full checklist.
15. **Creators**: invite by email (one-time link, expires after 7 days), pause and resume, per-creator stats.
16. **Earnings**: monthly statement from gross revenue to net, the 80/20 split, each creator's share, mark as paid, close the month. Until a payment gateway is chosen, an owner enters each month's revenue (gross, VAT, payment fees, refunds) by hand; a correction to a closed month is entered as an adjustment in the open month and shared 80/20. The owner panel also has a Requests page (content requests for creators) and an Access page (give or remove full access to any account by hand, every change recorded).

## Brand behaviours the product must enforce

- No infinite scroll. Lists end. Sessions end with "Done for today".
- Honest hours: only time with a video actually playing and the tab visible counts.
- No streaks. A rhythm view of days watched, with nothing to lose.
- No tests by default. The stage check is optional.
- Every video shows its host.
- Notifications are rare, kind and off by default.
- Autoplay-next is off by default.
- Copy follows the voice in the brand guide: short, warm, honest, never shaming. Hour thresholds are always "estimates".

## Learner-facing terms

Hours, Roadmap, Hosts, Up next, Done for today. Stages: seven, 1 to 7, each with a name (Hear it, Catch it, Follow it, Get it, Understand it, Join in, Live it) and estimated hours. Every video is labelled with its stage. The old four-stage scheme and the internal names (Superbeginner, Beginner, Intermediate, Advanced) are retired and never appear in learner copy. Launch content covers the first stages.

## Content model

- Video files never pass through our server. The browser uploads them directly to Mux using a one-time upload link created by our server; Mux tells us through a verified webhook when the video is ready.
- The database stores everything about a video except the file: title, slug, language, variety, stage, its place in that stage's order, topic, creator, duration, Mux asset and playback IDs, status, transcript segments and glossary links.
- Video status follows one path: Draft → Uploading → Processing → In review → Approved (live). From review it can go to Changes requested (back to the creator) or Rejected. Every change is stored with who, when and the note.
- Learners only ever see Approved videos.
- **Thumbnails**: every video always shows one picture, never an empty box. The order is: the creator's image, else the owner's image, else an automatic frame from the video (Mux still frame) at a moment the owner can pick, by default about a quarter of the way in. Uploaded images are 16:9 (1% tolerance), at least 1280×720, JPEG, PNG or WebP, up to 2 MB, checked on their real content, with a preview before saving, and can be replaced or removed (removing falls back to the next choice). The files are stored in Vercel Blob, never in the database; the database stores which image, who added it, when, and the owner's chosen moment. On a live video a creator's new or replaced image waits for an owner to approve it on the owner Thumbnails page (learners keep the current thumbnail; a decline carries a note); removing it applies at once. Locked videos still show their thumbnail (a single still frame only). If an image fails to load, the calm placeholder card shows at the same size. Thumbnail changes are recorded in the video history. Animated previews are not part of the MVP.
- **Free access is derived, not set.** The first 3 live videos of each stage, by that stage's video order, are free; all others need full access. The owner controls the order. When a video is reordered, moved to another stage, removed or taken off the site, the free set updates automatically. There is no per-video free flag.
- Full-access videos use Mux signed playback; free videos may be public.
- Transcripts are written by Instik in the review screen: time-coded segments with Arabic (with tashkeel), transliteration and English, plus word links to a per-language glossary.
- A creator's profile is their public host page.
- Languages stay as data in `content/languages.json`. The original sample videos, transcripts, glossary and hosts are imported once into the database (`npm run import:content`, safe to run again). A video whose transcript file exists but is invalid is kept as a hidden Draft and reported, and a later run completes it once the file is fixed.

## Roles

- **Learner**: everyone with an account.
- **Creator**: invite only. Upload and manage their own videos, see their own stats and earnings, never anyone else's. An owner sends the invitation by name and email; the link works once, lasts 7 days, and must be opened signed in with the invited email address. Accepting it makes the account a creator and creates their host page.
- **Owner**: Instik team, set from a configured list of owner emails (the `OWNER_EMAILS` setting) and never stored. Review, write transcripts, invite and pause creators, run monthly earnings, post content requests, and give or remove full access by hand (for testing, creators or gifts; counted views from those accounts count as paying learners).

## Creator earnings

- Each month, **80% of net revenue** goes to the creator pool and **20%** to Instik. Net revenue = subscription revenue minus VAT, payment fees and refunds.
- The pool is split by each creator's share of **counted views** that month.
- A **counted view**: at least 30 seconds of honest watch time (the same rules as Hours), at most once per learner per video per day, and only from learners with active full access at that time.
- During the month the dashboard shows an estimate. The owner closes the month, which locks the numbers. Money is stored in integer cents, and rounding never makes the shares add up to more than the pool.
- Each month's revenue figures (gross, VAT, payment fees, refunds) are filled in from Stripe, fetched when the owner asks and shown with when they were fetched. Entering them by hand stays as a marked fallback (for months before Stripe, or if Stripe cannot be reached); a month uses one source, never both. Test-mode and live-mode figures are never mixed. A refund that arrives after its month is closed becomes an adjustment in the next open month.
- Payouts are bank transfers made by the owner, then marked as paid. Automatic payouts (e.g. Stripe Connect) come later.

## Multi-language and Arabic rules

- Stage names and hour thresholds are stored per language in the database and editable by the owner (not in `content/languages.json`, which keeps language metadata only). Egyptian Arabic starts at stage 1 0 h, stage 2 40 h, stage 3 120 h, stage 4 240 h, stage 5 480 h, stage 6 800 h, stage 7 1200 h, always shown as estimates.
- Every learner-facing record belongs to a language. Progress, stage, hours and rhythm are tracked per language.
- URLs include the language: `/learn/arabic-egyptian/...`.
- The interface is English and left-to-right. Every target-language block carries its own `dir` and `lang` (for Egyptian Arabic: `dir="rtl"`, `lang="arz"`).
- Arabic text is stored with tashkeel; search and word matching strip tashkeel and normalise letter variants (أ/إ/ا).
- Fonts: Nunito (headlines), Inter (body/UI), IBM Plex Sans Arabic (Arabic UI), Noto Naskh Arabic (transcripts). Arabic sets about 1.4× the Latin size with tall line height.

## Stack

- Next.js (App Router) + React + TypeScript, one app, no separate Express server.
- Tailwind CSS, themed from `design-tokens.json`.
- PostgreSQL + Prisma.
- Auth.js: Google and email magic link.
- Mux or Cloudflare Stream for video.
- Stripe for subscriptions (decided).
- Vercel + managed Postgres for hosting.

## Launch readiness (spec 017)

- **Config check**: the app refuses to start in production if a required variable is missing or malformed; the message names the variable, never its value. Production never runs on Stripe test keys; `BILLING_LIVE=true` is required in production and only with live keys. Preview and local builds accept test keys.
- **Owner health page**: Stripe (and mode), Mux, Resend, database, webhooks and when each last received an event. No secrets.
- **Friendly errors**: not-found and error pages in the Instik design; server logs carry no personal data or secrets.
- **Legal pages**: Privacy, Terms, Refunds and cancellation, Imprint. Owner-editable text, clearly marked placeholder until lawyer-approved. Linked from footer, sign-in and checkout.
- **GDPR**: a learner can download their data and delete their account. Stripe is the payment record: deletion cancels the subscription and removes our link to the Stripe customer, but never deletes the customer in Stripe. Creator earnings and closed months are never changed; a deleted creator keeps a tombstone user row without email or name, and their videos come off the site.
- **Cookies**: essential only, listed on the privacy page; no banner.
- **Security**: CSP (report-only first), HSTS, frame and referrer headers; database-backed rate limits on sign-in, magic link, billing start, return and portal, earnings refresh and data export.
- **SEO**: titles, descriptions, sitemap, robots, share images. Live videos have a public preview page at `/videos/<language>/<slug>` (watching still needs sign-in). Owner, creator and settings pages are not indexed.
- **Emails**: sign-in and billing emails from the instik.online domain in the brand.
- **Runbook**: `docs/launch.md`.

## Still to decide (use placeholders until then)

Transliteration standard; final roadmap hour estimates; video host choice (Mux vs Cloudflare Stream).

**Decided (December 2026):** payment provider is Stripe. Currency is EUR, tax-inclusive. Full access is €4.00 a month or €40.80 a year (twelve months less 15%), with no intro discount. The one place these are set is `src/lib/billing/plans.ts`.
