# Tasks: Production Readiness

**Input**: `specs/017-production-readiness/` (plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md)

**Prerequisites**: plan.md, spec.md. Before writing Next.js code (error files, proxy, headers, metadata, route handlers, server actions) read the relevant guide in `node_modules/next/dist/docs/` (`AGENTS.md`).

**Tests**: Included (constitution IX): every pure rule module and every permission/deletion rule has a unit test written before its code.

**Format**: `- [ ] T### [P?] [US?] Description with file path`. `[P]` = different files, no dependency on an unfinished task.

**Rules for every task**: server-side role checks inside the Data Access Layer (`src/lib/<area>/service.ts`; only `store.ts` files query Prisma); inputs validated with zod; no secret, email, name, token or connection string in logs, errors or the health page; owner screens use design tokens, 44px targets, semantic elements and are recorded in `docs/design/README.md`; learner copy follows the brand voice and calls hour thresholds "estimates".

## Phase 1: Setup

- [X] T001 Amend `docs/product.md` for the seven levels, database thresholds, derived free access and the deleted-creator rule. **Done** with the constitution 2.2.0 amendment (2026-12-09). The "Launch readiness" section is T003.
- [X] T002 Amend the constitution to 2.2.0 (II, IV, VIII). **Done** via `/speckit-constitution` on 2026-12-09.
- [X] T003 Add a "Launch readiness" section to `docs/product.md`: config check, owner health page, friendly errors, legal pages, GDPR export and delete (Stripe is the payment record), cookies, security headers and rate limits, SEO and public video previews, branded emails, launch runbook.
- [X] T004 [P] Confirm designs for the learner screens and record them in `docs/design/README.md`: legal pages, settings "Your data" section with delete confirmation, error and not-found pages, seven-level Roadmap, locked-video prompt, public video preview page (`/videos/<language>/<slug>`); list the owner screens built without a separate design (health, legal editor, levels, video order, accounts). **Done** (2026-12-09): designs supplied, README updated; level names decided.
- [X] T005 [P] Create `tests/helpers/memory-store.ts`: a small in-memory store helper (pattern of `tests/helpers/earnings-memory.ts`) shared by the new service tests.

## Phase 2: Foundational (blocks all user stories)

- [X] T006 Edit `prisma/schema.prisma` per `data-model.md`: models `LanguageLevel` (unique `(languageCode, level)`; `level` 1 to 7; `minHours` int), `LanguageLevelChange` (append-only), `LegalPage` (`kind` enum PRIVACY, TERMS, REFUNDS, IMPRINT, unique; `body`; `approved`), `RateLimitHit` (index `(key, action, createdAt)`), `WebhookSeen` (`provider` STRIPE or MUX, one row each), `EmailLog` (`kind`, `sentAt`, `ok`; no addresses), `DeletionRecord` (`kind` SELF or OWNER, `role`, `at`; no identity); `User` gets `deletedAt DateTime?` (a tombstone's email becomes a unique placeholder, so `email` stays required); `Video` gets `level Int?`, `proposedLevel Int?`, `levelOrder Int`, status value `REMOVED`, and loses `stage`, `proposedStage`, `access`; `LearnerLanguage.stage` becomes `level Int`; enums `Stage` and `VideoAccess` removed. No new payment table and no change to the existing `CountedView`, `Payout` or earnings link columns (their `onDelete: SetNull` stays).
- [X] T007 Create migration `prisma/migrations/<timestamp>_production_readiness/migration.sql` via `npm run db:migrate` and hand-add: seed Egyptian Arabic `LanguageLevel` rows (0, 40, 120, 240, 480, 800, 1200); map `Video.stage` to `level` (hear-it 1, follow-it 3, understand-it 5, join-in 6 (by name)); set `levelOrder` from creation order per language and level; set each `LearnerLanguage.level` from its hours against the new thresholds (hours only, hours untouched); drop `VideoAccess`; change the `AccessGrantEvent` append-only trigger so a DELETE is allowed only when the transaction-local setting `app.allow_grant_event_delete = 'on'` is set (the deletion service sets it); UPDATE and any other delete stay refused. Existing rows stay valid.
- [X] T008 [P] Create `src/lib/log.ts`: `safeLog(event, fields)` with an allow-list of fields (route path without query, error name, digest, kind, ms), a scrub of emails and long token-like strings, one JSON line to stdout; `errorReference(digest)` helper. Test in `tests/unit/log.test.ts`: an email, a bearer token, a `postgres://` string and a request body are never emitted.
- [X] T009 [P] Create `src/lib/ratelimit/rules.ts` (pure `evaluateWindow({ countInWindow, limit, windowSeconds, oldestHitAt, now })` returning `{ ok: true } | { ok: false, code: "too-many", retryAfterSeconds }`; limits as constants: sign-in/magic link 10 per visitor per 10 minutes on top of the existing hourly rules, billing start and portal 10 per account per hour, billing return 20 per account per 10 minutes, owner earnings refresh 10 per owner per 10 minutes, export 5 per account per hour) and `tests/unit/ratelimit/rules.test.ts` (boundary, retry time, window slide).
- [X] T010 Create `src/lib/ratelimit/store.ts` and `src/lib/ratelimit/index.ts`: `checkAndRecord(action, key)` using salted hash keys (same salt as `src/lib/auth/throttle.ts`), lazy deletion of rows older than 1 day, and fail-open: a store error returns ok and calls `safeLog("ratelimit-store-down")`. Test fail-open in `tests/unit/ratelimit/index.test.ts`.
- [X] T011 [P] Create `src/lib/env-core.ts` (no `server-only`): pure `validateEnv(raw, { strict })` returning `{ ok } | { ok: false, problems: { name, reason }[] }`; `strict` is true only when `VERCEL_ENV=production`, so preview and local runs and builds accept test keys. Move the current rules from `src/lib/env.ts` into it and have `src/lib/env.ts` and `scripts/stripe-setup.ts` import it. Reasons never contain values.
- [X] T012 Edit `src/lib/site.ts` so a single `siteUrl()` and `isProduction()` are used everywhere; add `src/lib/seo/meta.ts` (new) helpers `pageMeta({ title, description, path, noindex? })` used by later stories.

**Checkpoint**: schema, migration, logging, rate limit core, env core in place.

## Phase 3: User Story 11 - Seven levels per language, editable (P1)

**Goal**: Roadmap, hours card, onboarding, library filter and video level all use L1 to L7 from the database; owners edit thresholds.

**Independent Test**: The Egyptian Arabic roadmap shows 0/40/120/240/480/800/1200 as estimates; an owner edit changes every place that shows levels; no learner loses hours; no live video becomes unreachable.

- [X] T013 [P] [US11] Test `tests/unit/levels/rules.test.ts`: `validateThresholds` (L1 must be 0, strictly increasing, seven values, non-negative integers), `levelForHours` (boundary at each threshold, forward-only advance), `levelProgress`, `hoursToNext`, replacing the cases in the current `tests/unit/hours/stages*.test.ts`.
- [X] T014 [US11] Create `src/lib/levels/rules.ts` (pure, replaces `src/lib/hours/stages.ts` and the stage parts of `src/lib/learner/profile-rules.ts`) and update the hours importers: `src/lib/hours/{service,queries,copy,manual-time}.ts`.
- [X] T015 [US11] Update the learner importers of the old stage type: `src/lib/learner/*` and onboarding code.
- [X] T016 [US11] Update the creator importers: `src/lib/creator/{rules,list,actions,store,upload-service}.ts`.
- [X] T017 [US11] Update the content importers: `src/lib/content/{taxonomy,schema,mappers,index,creator-reads}.ts`.
- [X] T018 [US11] Create `src/lib/levels/store.ts` and `service.ts`: `getLevels(languageCode)` (cached read), `updateLevels({ actor, languageCode, thresholds })` owner-only, validates with `validateThresholds`, writes `LanguageLevel` and `LanguageLevelChange` in one transaction, refuses a language marked available with fewer than seven rows. Test in `tests/unit/levels/service.test.ts` including a creator and a learner attempting the update.
- [X] T019 [US11] Remove the `roadmap.stages` estimates from `content/languages.json` and `src/lib/languages.schema.ts`; keep language metadata only; make the build fail if an available language has no seven `LanguageLevel` rows (check in `scripts/import-content.ts` and in `npm run build` via `prebuild`).
- [X] T020 [US11] Update `src/components/roadmap/StageList.tsx` (rename `LevelList.tsx`), `HoursRing.tsx`, `src/components/screens/RoadmapScreen.tsx`, `DoneScreen.tsx`, `src/components/shell/HoursCard.tsx`, `HoursPill.tsx`: seven levels with the current position and a plain "estimates" label; check existing level names and descriptions against the table and update where they differ.
- [X] T021 [US11] Update learner-facing components to L1 to L7: `src/components/marketing/Stages.tsx`, `src/components/settings/ProfileForm.tsx`, the onboarding level pick, `src/components/library/LibraryBrowser.tsx` filter.
- [X] T022 [US11] Update creator components to L1 to L7: `src/components/creator/{UploadForm,TopVideos,VideoTable,VersionUpload}.tsx`.
- [X] T023 [US11] Update owner components to L1 to L7: `src/components/owner/{FinalClassification,QueueTable,RequestForm,RequestsTable,ReviewWorkspace}.tsx` and `src/components/screens/OwnerReviewScreen.tsx`.
- [X] T024 [US11] Create owner page `src/app/(panel)/owner/levels/page.tsx` and `src/components/owner/LevelsForm.tsx` (server action calls `updateLevels`; clear refusal messages; shows last change by whom and when); add to owner nav and `docs/design/README.md`.
- [X] T025 [US11] Test the migration in `tests/unit/levels/migration-map.test.ts`: videos old four stages to L1, L3, L5, L6 (by name); learners placed by hours only (a learner with 130 h lands on L3; 5 h lands on L1 even from old FOLLOW_IT; 39 h on L1, 40 h on L2); hours never change.

**Checkpoint**: seven levels live everywhere; US10 can build on `Video.level`.

## Phase 4: User Story 10 - First three videos of each level are free (P1)

**Goal**: Access derives from owner order; no per-video flag.

**Independent Test**: A level with five live videos: 1 to 3 play for a free learner, 4 and 5 locked; reorder, remove, take down, move level: the free set follows on the next load.

- [X] T026 [P] [US10] Test `tests/unit/access/free-set.test.ts`: fewer than three live videos (all free), exactly three, reorder, removal, non-live videos ignored, level move, `REMOVED`, tie on order broken by id, deterministic.
- [X] T027 [US10] Create `src/lib/access/free-set.ts` (pure `freeSet(videos)` = first three live videos by `levelOrder` per language and level) and `src/lib/access/store.ts` (one indexed read of live `(id, level, levelOrder)` per language).
- [X] T028 [US10] Replace every use of `video.access` and `VideoAccess` with the free set: `src/lib/billing/{access,playback,subscription}.ts`, `src/lib/content/{library,mappers}.ts`, `src/lib/content/import/store.ts`, `src/lib/review/{service,store}.ts`, `src/components/screens/WatchScreen.tsx`, `src/app/api/thumbnails/[videoId]/frame/route.ts`, `src/lib/thumbnails/{reads,frame-url}.ts`. Tests update in `tests/unit/billing/*` for subscribed, granted, owner and free learners; locked video keeps single-frame thumbnail.
- [X] T029 [US10] Remove the free/full control from the owner review (`src/components/owner/FinalClassification.tsx`, `src/lib/review/service.ts`): owner sets level only; approve places the video at the end of its level (`levelOrder` = max + 1).
- [X] T030 [US10] Create `src/lib/review/order.ts` service and store: `reorderLevel({ actor, languageCode, level, orderedVideoIds })` owner-only, rewrites a gapless order in one transaction, rejects ids not in that level, last save wins; test in `tests/unit/review/order.test.ts` (creator refused, duplicate ids, missing ids).
- [X] T031 [US10] Create `src/app/(panel)/owner/videos/order/page.tsx` and `src/components/owner/LevelOrderList.tsx`: per-level list with move up and down buttons (keyboard accessible), the first three marked "Free"; record in `docs/design/README.md`.
- [X] T032 [US10] Calm locked-video prompt and library lock state use the derived result; a watched video that becomes locked keeps hours and history (test in `tests/unit/hours/locked-keeps-hours.test.ts`).

**Checkpoint**: free set derived everywhere.

## Phase 5: User Story 1 - Safe config and owner health page (P1)

**Goal**: Bad setups refuse to start; owner sees service status.

**Independent Test**: Quickstart steps 1 and 2.

- [X] T033 [P] [US1] Test `tests/unit/env/production.test.ts` for the table in `contracts/config.md`: with `VERCEL_ENV=production`, each missing or malformed variable, test key, missing `BILLING_LIVE=true`, http or non-instik.online address, off-domain sender, empty `OWNER_EMAILS`; in every mode `BILLING_LIVE=true` with a test key and a live key without it; with `VERCEL_ENV=preview` or unset, test keys and optional billing are accepted; messages name the variable and never contain the value.
- [X] T034 [US1] Implement the strict profile in `src/lib/env-core.ts` per `contracts/config.md` (only when `VERCEL_ENV=production`); call it from `src/instrumentation.ts` and from a new `prebuild` script `scripts/check-env.ts` (`package.json` `"prebuild": "tsx scripts/check-env.ts"`), a no-op for preview and local builds, so a bad production deployment fails the build.
- [X] T035 [P] [US1] Create `src/lib/health/store.ts`: `recordWebhookSeen(provider, outcome)`, `recordEmailSent(kind, ok)` (called by T068), `lastWebhookSeen()`, `lastEmailSent()`, `pingDatabase()`. Call `recordWebhookSeen` in `src/lib/billing/webhook.ts` and `src/lib/mux/webhook-service.ts` after signature verification.
- [X] T036 [US1] Create `src/lib/health/service.ts` (owner-only; returns booleans, Stripe mode from key prefix, timestamps or null, overall "All set" or the list of what is missing; never any value) and test in `tests/unit/health/service.test.ts`: a creator and a learner are refused; output JSON contains no key, secret or connection string even when env holds them.
- [X] T037 [US1] Create `src/app/(panel)/owner/health/page.tsx` and `src/components/owner/HealthTable.tsx` (plain statuses, "never" for no event, link to `docs/launch.md` steps); add to owner nav and `docs/design/README.md`.

## Phase 6: User Story 3 - Legal and trust pages (P1)

**Goal**: Four pages, editable text, placeholders flagged, linked everywhere.

**Independent Test**: Quickstart step 4.

- [X] T038 [P] [US3] Create `src/lib/legal/placeholders.ts` (placeholder markdown per kind, clearly marked as placeholder and not legal advice; refund text matches current billing: cancel any time, access until period end, no pro-rata) and `src/lib/legal/markdown.ts` (tiny renderer: headings, paragraphs, lists, links, escapes all HTML) with `tests/unit/legal/markdown.test.ts` (script tags and raw HTML are escaped, `javascript:` links dropped).
- [X] T039 [US3] Create `src/lib/legal/store.ts` and `service.ts`: `getLegalPage(kind)` (body, approved, updatedAt, falls back to placeholder when empty or missing), `saveLegalPage({ actor, kind, body, approved })` owner-only, body at most 100,000 characters. Test owner-only and fallback in `tests/unit/legal/service.test.ts`.
- [X] T040 [US3] Create public pages `src/app/(app)/(marketing)/{privacy,terms,refunds,imprint}/page.tsx` (privacy exists: rework) using `src/components/legal/LegalPage.tsx` with the placeholder notice when not approved and "last updated" when approved; unique title and description via `pageMeta`.
- [X] T041 [US3] Add the four links to `src/components/marketing/MarketingFooter.tsx` and the app shell footer; add Terms and Privacy wording and links to the sign-up step (`src/app/(app)/(shell)/sign-in/`, onboarding account step) and Terms, Privacy and Refund links to the checkout start (`src/components/billing/PlanSection.tsx`, `src/app/billing/start/`).
- [X] T042 [US3] Create owner editor `src/app/(panel)/owner/legal/page.tsx` and `src/components/owner/LegalEditor.tsx` (textarea, preview, approve checkbox, last edited by and when); record in `docs/design/README.md`.

## Phase 7: User Story 2 - Data download and account deletion (P1)

**Goal**: Learners export and delete; owners control any account.

**Independent Test**: Quickstart step 5.

- [X] T043 [P] [US2] Test `tests/unit/privacy/export.test.ts`: export contains only the learner's own data (profile, languages and level, preferences, hours, manual time, rhythm days, answers, waitlist and their Subscription data: status, plan, period dates, no card data) and none of another learner's; there are no payment records in it (Stripe holds them); a user with no data still exports.
- [X] T044 [P] [US2] Test `tests/unit/privacy/delete.test.ts`: subscription cancel failure stops deletion with nothing changed; success removes profile, accounts, sessions, learner tables, Subscription row and waitlist entries and clears `stripeCustomerId`; the fake Stripe client is never asked to delete the customer; counted views remain with the learner link cleared; **closed months, creator earnings and payouts are identical before and after any deletion** (and the append-only tables are not written); creator self-delete refused; owner deleting a learner and a creator works and records the actor; a deleted creator is a tombstone (placeholder email, no name, cannot sign in), videos are `REMOVED`, Mux assets deleted; creator with videos in review or an unpaid payout needs explicit confirmation; late Stripe event for the unlinked customer creates nothing; two sessions end; the learner's `AccessGrantEvent` rows are deleted and no other change to that table is possible.
- [X] T045 [US2] Create `src/lib/privacy/store.ts` (collect export rows; learner delete in one transaction: clear `stripeCustomerId`, delete Subscription and learner rows, set `app.allow_grant_event_delete`, delete the user so existing SET NULL applies; creator tombstone: placeholder email, clear name and image, delete accounts and sessions, set `deletedAt`, set videos `REMOVED`; write `DeletionRecord`) and `src/lib/privacy/service.ts` (`exportData({ actor, targetUserId })`, `deleteAccount({ actor, targetUserId, confirm })`: learner self, creator refused on self, owner any; cancel the Stripe subscription first via `src/lib/billing/stripe.ts` and never delete the Stripe customer; delete Mux assets for a creator's videos through `src/lib/mux/gateway.ts`). Never write earnings, payout or counted-view rows.
- [X] T046 [US2] Make Stripe webhook handling ignore events for a customer id that no user is linked to (after deletion the link is gone): edit `src/lib/billing/webhook.ts` and `src/lib/billing/sync.ts` so such events are recorded as unmatched and create no user, access or subscription; test in `tests/unit/billing/deleted-customer.test.ts`.
- [X] T047 [US2] Create route `src/app/api/privacy/export/route.ts` (signed-in learner, rate limited 5 per hour with 429 and wait time, `Content-Disposition` JSON download, no caching) and the settings section `src/components/settings/DataSection.tsx` in `src/app/(app)/(shell)/settings/page.tsx` (download button; delete with plain "what is removed, what is kept, cannot be undone" copy and a typed confirmation word; creators and owners see how to ask Instik / owner link).
- [X] T048 [US2] Create owner pages `src/app/(panel)/owner/accounts/page.tsx` and `[id]/page.tsx` with `src/components/owner/AccountAdmin.tsx`: search an account, export, delete (with warnings listed for creators), pause and resume; reuse the existing creator pause logic; record in `docs/design/README.md`.
- [X] T049 [US2] Owner full-control audit (FR-024a): list every owner capability (video status and level and order, creators and invitations, access grants, earnings and revenue, legal pages, levels, content requests, accounts), add `tests/unit/roles/owner-full-control.test.ts` asserting owner can and learner and creator cannot for each service entry point, and fix any gap found.

## Phase 8: User Story 9 - Launch runbook (P1)

**Independent Test**: A newcomer follows it to a passing smoke test.

- [X] T050 [US9] Write `docs/launch.md` per `contracts/config.md` and spec User Story 9: production env vars (name, source, shape only; nothing secret), Neon production branch, backups and restore test, Stripe live webhook and live price, Mux production environment with webhook and signing key, Google OAuth publishing and redirect, Resend domain (SPF, DKIM, DMARC) and sender, Vercel domain and https, CSP report-only then enforce, first-owner setup, rollback, the tick-box smoke test (quickstart steps 1 to 11), what never to paste into chat or commit, and an **Open items** section with "Move CSP from `'unsafe-inline'` to nonces (needs dynamic rendering; revisit if PPR is dropped)".
- [X] T051 [P] [US9] Update `.env.example` to match `contracts/config.md` (production-required marked, comments) and link `docs/launch.md` from `README` if one exists.

## Phase 9: User Story 4 - Friendly errors and safe logs (P2)

- [X] T052 [P] [US4] Test `tests/unit/errors/onrequest.test.ts`: `onRequestError` logs time, route, error name and digest only; a thrown error whose message holds an email and a token is scrubbed (SC-012); the error page props expose only the digest, never the message or stack in production (FR-012).
- [X] T053 [US4] Add `onRequestError` to `src/instrumentation.ts` calling `safeLog`. Read `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/{error,not-found,instrumentation}.md` first.
- [X] T054 [US4] Create `src/app/error.tsx` and `src/app/global-error.tsx` (own `<html>`, brand fonts and tokens inline, "Try again" and "Go home", short reference from `error.digest`, no technical detail) and rework `src/app/not-found.tsx` (links to library and home) using `src/components/errors/ErrorCard.tsx`; add `src/app/(app)/(shell)/error.tsx` so shell navigation stays usable.

## Phase 10: User Story 5 - Security headers and rate limits (P2)

- [X] T055 [P] [US5] Test `tests/unit/security/headers.test.ts`: the header list from `next.config.ts` includes HSTS, `X-Frame-Options`, `frame-ancestors 'none'`, `nosniff`, referrer policy, permissions policy and a CSP covering Stripe, Mux (media, connect, img), Google, Vercel Blob and fonts; `'unsafe-eval'` only outside production; the `source` pattern matches every path, including `/owner`, `/creator`, `/api` and the preview page (SC-006).
- [X] T056 [US5] Create `src/lib/security/headers.ts` (pure header builder, CSP in `Content-Security-Policy-Report-Only` while `CSP_ENFORCE` is not `true`) and use it in `next.config.ts` `headers()`.
- [X] T057 [US5] Apply `src/lib/ratelimit` to the real endpoints: the sign-in and magic-link actions in `src/lib/auth/actions.ts` (including the Google entry action, alongside the existing hourly throttle), `src/app/billing/start/route.ts`, `src/app/billing/portal/route.ts`, `src/app/billing/return/route.ts`, the earnings refresh action in `src/lib/earnings/actions.ts` (on top of the existing cooldown) and export (T047); calm "Please wait a moment" message with seconds (HTTP 429 for route handlers). Tests in `tests/unit/ratelimit/applied.test.ts`: normal use never limited; a burst of 30 requests to each is limited (SC-007).
- [ ] T058 [US5] Verify under the CSP in a local production build: video playback, Stripe checkout redirect, Google sign-in, fonts and images all work; fix directives in `src/lib/security/headers.ts`; note results in quickstart step 7. **Open**: the policy is written and report-only; a real browser pass (video, Mux upload, Google, Stripe redirect) has not been done.

## Phase 11: User Story 6 - SEO and sharing (P2)

- [X] T059 [P] [US6] Test `tests/unit/seo/sitemap.test.ts` and `robots.test.ts`: sitemap lists public pages, legal pages, live hosts and live video preview pages only (no Draft, Uploading, Processing, In review, Changes requested, Rejected, REMOVED, owner, creator, settings, sign-in, onboarding); robots allows `/videos/` and disallows `/owner`, `/creator`, `/settings`, `/sign-in`, `/onboarding`, `/invite`, `/billing`, `/api`, `/learn/*/watch`, `/learn/*/roadmap`, `/learn/*/done`.
- [X] T060 [US6] Update `src/app/sitemap.ts` (live video previews, hosts and legal pages via the live-only read) and `src/app/robots.ts` per T059; leave `src/proxy.ts` and `src/lib/auth/gate.ts` unchanged so the watch route stays gated and the `/videos/...` preview is public; add `robots: { index: false }` metadata to owner, creator, settings, sign-in, onboarding and invite layouts/pages.
- [X] T061 [US6] Add unique title and description with `pageMeta` to home, pricing, about, legal pages, library, host pages and the video preview page (`generateMetadata`).
- [X] T062 [P] [US6] Test `tests/unit/seo/preview-page.test.ts`: a live video's preview shows title, thumbnail, description, level, host and free or full (from the derived free set) with a "Sign in to watch" link that goes through the existing sign-in gate with `returnTo` the watch page; Draft, Uploading, Processing, In review, Changes requested, Rejected and REMOVED videos return not-found; no player or playback token appears.
- [X] T063 [US6] Create the public preview page `src/app/(app)/(marketing)/videos/[language]/[slug]/page.tsx` with `src/components/marketing/VideoPreview.tsx` (read through a live-only Data Access Layer function in `src/lib/content/library.ts`; `notFound()` for anything not live; locked-video thumbnail is a single still frame; design per T004).
- [X] T064 [US6] Create `opengraph-image` for the library (`src/app/(app)/(shell)/learn/[language]/opengraph-image.tsx`) and for the preview page (`src/app/(app)/(marketing)/videos/[language]/[slug]/opengraph-image.tsx`: thumbnail, title, host; live videos only, 404 otherwise); keep the home image; check on a share-preview tool.

## Phase 12: User Story 7 - Cookie list (P3)

- [X] T065 [US7] Audit cookies in a clean browser across all areas; create `src/lib/privacy/cookies.ts` (name, purpose, duration, essential) and render it on the privacy page with the "only essential cookies, no banner, no advertising or cross-site tracking" statement and a note on Stripe and Mux hosted-page cookies. **Done in code** (cookie list at `src/lib/legal/cookies.ts`, privacy page, Mux player `disableCookies`); the clean-browser audit is part of T069.
- [X] T066 [US7] Test `tests/unit/privacy/cookies.test.ts`: scans `src/` for cookie names set by Auth.js config, `cookies().set`, `document.cookie` and fails if a name is not in the list. **Done** as `tests/unit/legal/cookies.test.ts`.

## Phase 13: User Story 8 - Branded emails (P3)

- [X] T067 [P] [US8] Test `tests/unit/emails/templates.test.ts`: sign-in email has brand header, expiry line, ignore line, plain-text part; billing templates contain no card data; sender helper refuses a non-instik.online address in production.
- [X] T068 [US8] Create `src/emails/layout.ts`, `signin.ts`, `billing.ts` (subscription started, payment failed, subscription ended; none duplicates a Stripe receipt); switch `src/lib/auth/email.ts` to them; write `EmailLog` (kind, time, ok) after each send; wire billing emails in `src/lib/billing/sync.ts` for the three events.

## Phase 14: Polish and cross-cutting

- [ ] T069 [P] Walk quickstart steps 1 to 11 and record results in `specs/017-production-readiness/quickstart.md`. **Open**: needs a running app with a migrated database; not done.
- [X] T070 [P] Run `npm run lint && npm run typecheck && npm test && npm run build`; fix failures.
- [ ] T071 Run the migration against a copy of production-like data (Neon branch) and confirm SC-015 (no lost hours, no unreachable live video); record in `docs/launch.md`. **Open**: the migration has NOT been run against any database yet.
- [X] T072 Review checklist pass against constitution II, III, IV, V, VI, VIII, X, XI, XII, XIII for changed code; update `docs/design/README.md` with all owner screens built. **Done (2026-12-09)**: II stage words follow the designs; III hours untouched by access (`locked-keeps-hours`), counting code unchanged; IV thresholds in the database, none in `content/languages.json`; VI designs followed, owner screens recorded in `docs/design/README.md`; VIII every learner read is live-only (preview and sitemap included), REMOVED added; X no secret in health, logs or errors, zod on every new action; XI every owner action checked in the service (`owner-full-control`); XII no earnings, payout or counted-view row is written by any deletion (`privacy/delete`). V and XIII not touched.

## Dependencies and order

- Phase 1 and 2 first. T003 and T004 (product.md section and designs) gate UI work; T006 and T007 gate every story. T001 and T002 are done.
- US11 (levels) before US10 (free videos). US1, US3, US2 and US9 are independent of each other after Phase 2; US2 needs the REMOVED status (T006) and US3 needs the footer. US4 to US8 are independent after Phase 2; US5's rate limits touch US2's export route.
- Within each story: tests, then store/service, then routes and screens.

## Parallel examples

- After Phase 2: T013, T026, T033, T038, T043, T044, T052, T055, T059, T062, T067 (all tests, different files).
- T035 with T038; T050 with T051; T054 with T060.

## Implementation strategy

- **MVP for launch**: Phases 1 and 2, then US11, US10, US1, US3, US2, US9 (all P1). Do not launch without them.
- Then P2 (US4 errors, US5 security, US6 SEO) and P3 (US7 cookies, US8 emails); ship CSP in report-only first and enforce during the smoke test.
- Deploy migrations (T007) on a Neon branch first and verify (T071) before the production branch.
