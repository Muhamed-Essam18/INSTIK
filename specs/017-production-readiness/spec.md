# Feature Specification: Production Readiness

**Feature Branch**: `017-production-readiness`

**Created**: 2026-12-09

**Status**: Draft

**Input**: User description: "Production readiness for launch at instik.online: config check, owner health page, error pages, legal and trust pages, GDPR export and deletion, cookie list, security headers and rate limits, SEO and sharing, branded emails, launch runbook."

## What already exists (not redone here)

Read from `docs/product.md`, the constitution and specs 001–016. This spec fills gaps only:

- A startup environment check already validates the main variables, refuses a live Stripe key without `BILLING_LIVE=true`, and checks Mux settings as pairs. The gap: it does not stop production from running with test keys, does not require `BILLING_LIVE=true` to go with a live key in both directions, and does not make every production-only value required.
- A sign-in email send limit (hashed visitor address) and a waitlist limit exist. The gap: no limit on magic link requests as a whole, checkout start, or the access-refresh endpoint.
- A basic privacy page, `robots`, `sitemap`, a not-found page and one Open Graph image exist. The gap: they are thin (no terms, refund or imprint, no per-page titles and descriptions everywhere, library and video pages without their own share image, owner and creator pages not explicitly excluded).
- Stripe and Mux webhooks with verified signatures exist (specs 007, 009). The gap: nobody can see whether they are working.
- Settings let a learner manage billing (spec 007). The gap: no data download, no account deletion.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The owner cannot launch with a broken or unsafe setup (Priority: P1)

The owner deploys to production. If any required setting is missing or malformed, or a setting contradicts the launch mode, the app refuses to start and says exactly which setting is wrong, never showing its value. Afterwards the owner opens a health page and sees at a glance whether each outside service is set up and alive.

**Why this priority**: A silent misconfiguration (test Stripe keys in production, missing webhook secret) means lost money or a broken sign-in on launch day.

**Independent Test**: Start the app in production mode with each required setting removed or malformed in turn, then with test Stripe keys, then with `BILLING_LIVE=true` and a test key; each must refuse with a message naming only that setting. Then open the health page as an owner, a creator and a learner.

**Acceptance Scenarios**:

1. **Given** production mode and a missing or malformed required setting, **When** the app starts, **Then** it refuses to start and the message names the setting and what is wrong, without printing its value.
2. **Given** production mode and a Stripe test key, **When** the app starts, **Then** it refuses to start.
3. **Given** `BILLING_LIVE=true` and a Stripe test key, or a live key without `BILLING_LIVE=true`, **When** the app starts, **Then** it refuses to start in every mode.
4. **Given** development mode with test keys, **When** the app starts, **Then** it starts as today.
5. **Given** an owner opens the health page, **When** it loads, **Then** it shows, for Stripe (and whether it is test or live mode), Mux, Resend, the database and the Stripe and Mux webhooks, whether each is configured and when each last received an event (or "never"), and no secret, key fragment or connection string appears.
6. **Given** a learner or creator, or a signed-out visitor, **When** they open the health page address, **Then** they cannot see it.

---

### User Story 2 - A learner can download their data and delete their account (Priority: P1)

In settings, a learner can download everything Instik holds about them in a readable file, and can delete their account after a clear confirmation.

**Why this priority**: A legal duty for learners in the EU, and a trust promise on a platform for adults.

**Independent Test**: With a test learner who has hours, answers, preferences and a subscription, download the data and check it contains them (including Subscription data); delete the account and check the subscription is cancelled, the Stripe customer still exists in Stripe, sign-in starts fresh, and counted views remain without identity.

**Acceptance Scenarios**:

1. **Given** a signed-in learner, **When** they choose to download their data, **Then** they receive a file with their profile, languages and level, preferences, hours and manual time, rhythm days, comprehension answers, waitlist entries and subscription data (status, plan, period dates), in a readable form; payment records stay in Stripe.
2. **Given** the learner chooses delete, **When** they read the confirmation, **Then** it says plainly what is removed, what is kept and why, and that it cannot be undone, and they must confirm deliberately (for example by typing a word).
3. **Given** a learner with an active subscription, **When** they confirm deletion, **Then** the subscription is cancelled first; if cancelling fails, the account is not deleted and the learner is told to try again.
4. **Given** deletion completes, **When** the learner tries to sign in with the same method, **Then** it starts a fresh account with no history, and no email, name, picture or learning data from before is kept.
5. **Given** a deleted learner had counted views, **When** creator earnings are shown, **Then** creator figures and closed months are identical, and the kept counted views carry no name, email or other way to identify the person; **And** the customer and its invoices still exist in Stripe but Instik holds no link to them.
6. **Given** an owner, **When** they open any account (learner or creator) in the owner panel, **Then** they can download that account's data, delete the account, and pause or resume a creator, with the same confirmation, subscription cancellation and anonymisation rules, and every action is recorded with who did it and when.
7. **Given** an owner deletes a creator account, **When** it completes, **Then** the creator's profile and host page are removed, their videos are taken off the site and out of learner view, their personal data is removed or anonymised, and earnings, closed months and payout records stay unchanged and carry no identity beyond what accounting law requires.
8. **Given** a creator, **When** they use deletion in their own settings, **Then** the screen explains they must ask Instik, who can do it for them, and nothing is deleted.
9. **Given** an owner's own account, **When** they delete their own learner data, **Then** it is handled as any learner's; their owner role comes from the configured owner list and is changed there, not by deletion.

---

### User Story 3 - Visitors can find and trust the legal pages (Priority: P1)

Privacy policy, Terms of service, Refund and cancellation policy, and Imprint/contact are reachable from the footer, the sign-up step and the checkout. Their text can be replaced by the owner without a code change; until approved wording is pasted in, each page clearly says it is placeholder text.

**Why this priority**: Taking payment and personal data without these is a launch blocker.

**Independent Test**: Open each page from the footer, sign-up and checkout; edit the wording as an owner; confirm the page updates and the placeholder notice disappears only when the owner marks it approved.

**Acceptance Scenarios**:

1. **Given** any marketing or app page, **When** a visitor looks at the footer, **Then** links to all four pages are present.
2. **Given** the sign-up step and the checkout start, **When** a visitor reaches them, **Then** short wording and links to Terms and Privacy (and Refund at checkout) are visible before they continue.
3. **Given** a page still holds placeholder text, **When** anyone opens it, **Then** a clear notice says the text is a placeholder and not legal advice.
4. **Given** an owner pastes new wording and marks it approved, **When** a visitor opens the page, **Then** they see the new wording without the notice and with a "last updated" date.
5. **Given** a page's wording is empty or fails to load, **When** it is opened, **Then** the placeholder is shown rather than an error.

---

### User Story 4 - Errors are calm, and logs are safe (Priority: P2)

A missing page or an unexpected failure shows a friendly page in the Instik design with a way back. Behind the scenes the failure is logged for the owner without any personal data or secrets.

**Why this priority**: Launch day will have surprises; learners should never see a raw failure and logs must not become a data leak.

**Independent Test**: Visit a made-up address and force a server failure; check both pages, and check the log entry contains no email, name, token, key or connection string.

**Acceptance Scenarios**:

1. **Given** an address that does not exist, **When** it is opened, **Then** a friendly not-found page in Instik voice offers links back to the library or home.
2. **Given** an unexpected server failure on a page, **When** it happens, **Then** a friendly error page with "Try again" and a way home is shown, with no technical detail.
3. **Given** any logged error, **When** the owner reads the log, **Then** it has a time, the place (route), an error kind and a short reference that also appears on the error page, and never an email, name, session or token, request body, secret or database address.
4. **Given** a failure in the signed-in shell, **When** it happens, **Then** the learner's navigation stays usable.

---

### User Story 5 - The site is hardened against abuse (Priority: P2)

Browsers receive protective headers, and endpoints that can be abused or that cost money or email are rate limited.

**Why this priority**: Magic links and checkout are the obvious targets for spam and cost abuse.

**Independent Test**: Inspect responses for the headers; send a burst of requests to each limited endpoint and check the limit and the calm message, then check normal use is unaffected.

**Acceptance Scenarios**:

1. **Given** any page response, **Then** it carries a content security policy, strict transport security, a frame restriction, a referrer policy and a content-type sniffing restriction, and the site (including Mux playback, Stripe checkout, Google sign-in, fonts and images) still works fully under them.
2. **Given** repeated sign-in attempts, magic link requests, checkout starts (billing start, portal and return) or earnings refreshes from one visitor or account over a short window, **When** the limit is exceeded, **Then** further attempts are refused with a calm "Please wait a moment and try again" and a wait time, and the limit lifts by itself.
3. **Given** normal use (a learner signing in, subscribing, refreshing access once or twice), **Then** no limit is ever hit.
4. **Given** the rate limit store is unavailable, **Then** sign-in and checkout still work (fail open for learners) and the failure is logged.

---

### User Story 6 - Pages are findable and share well (Priority: P2)

Public pages have their own titles and descriptions, a sitemap lists the pages worth indexing, and the home, library and video pages show a branded preview when shared. Owner and creator pages are never indexed.

**Why this priority**: Launch needs discoverability and good-looking links; private areas must not leak into search.

**Independent Test**: Fetch the sitemap and robots file; inspect each public page's title, description and share image; check that owner and creator pages are marked not indexable.

**Acceptance Scenarios**:

1. **Given** each public page (home, pricing, about, the four legal pages, library, host pages, video pages), **Then** it has a unique title and a description in Instik voice.
2. **Given** the sitemap, **Then** it lists public pages and live (Approved) videos and hosts only, and never lists drafts, in-review videos, owner, creator, settings, sign-in or onboarding pages.
3. **Given** the owner and creator areas, **Then** they are excluded in the robots file and are marked not indexable on the pages themselves.
4. **Given** the home, library or a video preview link is shared, **Then** the preview shows a branded image with the right title; a video's preview shows its thumbnail, level and host.
5. **Given** a live video, **When** a signed-out visitor or a crawler opens its preview page, **Then** they see title, thumbnail, description, level, host and a "Sign in to watch" button, never the player, and the page is in the sitemap.
6. **Given** the visitor presses "Sign in to watch", **Then** they go through sign-in and return to the watch page; only watching while signed in is counted.
7. **Given** a video that is Draft, in review, Rejected or REMOVED, **When** its preview or watch address is opened by a visitor, **Then** it returns not-found (404) with no preview, image or details.

---

### User Story 7 - Cookies are listed and honestly described (Priority: P3)

The privacy page lists every cookie the site sets, what it is for and how long it lasts. If all are essential, no banner is shown and the page says so.

**Why this priority**: Needed for honesty and to avoid a banner nobody asked for.

**Independent Test**: Browse the whole site signed out, signed in, through checkout and the player in a clean browser; compare the cookies set with the list.

**Acceptance Scenarios**:

1. **Given** a clean browser used across every area, **When** cookies are inspected, **Then** each is on the privacy page's list and every one is essential (sign-in, security, remembered preferences needed to deliver the service).
2. **Given** a new cookie is added later, **Then** a check fails until it is added to the list.
3. **Given** all cookies are essential, **Then** no banner appears and the privacy page states that Instik sets only essential cookies and uses no advertising or cross-site tracking.
4. **Given** payment and video services set their own cookies on their pages, **Then** the list says so where it applies.

---

### User Story 8 - Emails look and sound like Instik (Priority: P3)

Sign-in links and billing emails come from an instik.online address, with the brand look and voice.

**Independent Test**: Request a sign-in link and trigger a billing email in a test mailbox; check sender domain, brand and plain-text version.

**Acceptance Scenarios**:

1. **Given** a sign-in request, **Then** the email comes from an address on instik.online, uses the Instik look, short warm wording, a plain-text version, and states that the link expires and can be ignored if not requested.
2. **Given** a billing event that sends an email (subscription started, payment failed, subscription ended), **Then** it comes from the same domain and uses the same look; where Stripe sends the receipt itself, Instik does not duplicate it.
3. **Given** a production start with a sender not on instik.online, **Then** the config check refuses to start.

---

### User Story 9 - A launch runbook the owner can follow (Priority: P1)

`docs/launch.md` gives exact, ordered steps to go live, ending with a smoke test.

**Independent Test**: A person who has not set up the project follows it from start to finish and reaches a passing smoke test without asking anyone.

**Acceptance Scenarios**:

1. **Given** the runbook, **Then** it covers: every production environment variable (name, where its value comes from, example of shape only); the Neon production branch and backup/restore settings; the Stripe live webhook and live prices; the Mux production environment and its webhook and signing key; Google OAuth publishing and the production redirect address; the Resend domain verification and sender; and domain and HTTPS.
2. **Given** the smoke test section, **Then** it lists post-deploy checks the owner can tick: health page all green, sign-in by email and Google, subscribe with a real small payment and refund it, cancel, upload and play a video, share link preview, error page, data download, and delete a test account.
3. **Given** the runbook, **Then** it includes how to roll back and who to contact when something fails, and what must never be pasted into chat or committed.

---

### User Story 10 - The first three videos of every level are free (Priority: P1)

Free access is no longer a flag an owner sets per video. In each level, the first three videos in that level's order are free; every other video needs a subscription.

**Why this priority**: It decides what a visitor can watch before paying, so it must be settled before launch.

**Independent Test**: With a level holding five approved videos, check videos 1 to 3 play for a free learner and 4 and 5 are locked; then reorder, remove and take a video off the site, and check the free set follows without any manual change.

**Acceptance Scenarios**:

1. **Given** a level with at least three live videos, **When** a free learner opens them, **Then** exactly the first three in the level's order are watchable and all others are locked with the calm subscribe prompt.
2. **Given** the owner moves a locked video into the first three, **Then** it becomes free and the video it displaced becomes locked, immediately, with no other change.
3. **Given** a free video is removed, unpublished, rejected, or its creator is deleted, **Then** the next video in order becomes free so the level still has up to three free, and only live videos count.
4. **Given** a level with fewer than three live videos, **Then** all of them are free.
5. **Given** a video moves to another level, **Then** it takes its place at the end of the new level's order unless the owner places it, and both levels' free sets update.
6. **Given** the owner reviews a video, **Then** there is no free or full choice any more; the owner sets its level, and orders videos within each level (new videos go to the end).
7. **Given** a subscribed learner, an owner-granted account or an owner, **Then** every live video is available, as today.
8. **Given** a learner has watched a video that later becomes locked, **Then** their hours, history and rhythm are kept, and only new playback is locked.

---

### User Story 11 - The roadmap has seven levels, set per language and editable (Priority: P1)

The Roadmap shows seven levels, L1 to L7, each with an hours threshold. Levels replace the four stages everywhere (roadmap, video level, library filter, onboarding level pick). Thresholds belong to each language, can be edited by an owner, and are always labelled as estimates.

**Why this priority**: The roadmap is the core promise; placeholder thresholds undermine it at launch.

**Independent Test**: Open the Egyptian Arabic roadmap and compare with the table; change one as an owner and check every place that shows levels follows.

**Acceptance Scenarios**:

1. **Given** Egyptian Arabic, **Then** thresholds are L1 0h, L2 40h, L3 120h, L4 240h, L5 480h, L6 800h, L7 1200h.
2. **Given** the Roadmap page, **Then** it shows all seven levels with the learner's current position and says plainly that the hour thresholds are estimates.
3. **Given** an owner edits a language's thresholds, **When** they save, **Then** the change applies everywhere levels are shown and is recorded with who and when.
4. **Given** invalid thresholds (L1 not 0, not strictly increasing, or negative), **Then** saving is refused with a clear message.
5. **Given** a language with no thresholds, **Then** it cannot be marked available.
6. **Given** the existing roadmap levels and descriptions, **Then** each is checked against this table and updated where it differs (today: four stages with placeholder thresholds 30h, 100h and 250h, defined in the language data file).
7. **Given** learners and videos already placed in the old four stages, **Then** learners are placed by their hours against the new thresholds (hours are never changed), and videos are mapped Hear it to L1, Follow it to L2, Understand it to L4 and Join in to L6, so no live video becomes invisible or unreachable.

---

### Edge Cases

- A level has no live videos: its roadmap entry still shows and the library says calmly that videos are coming.
- Two owners reorder the same level at once: the last save wins and the order stays consistent with no gaps or duplicates.
- A threshold edit moves a learner to a different level: hours are unchanged and no "demotion" message is shown.

- Production (`VERCEL_ENV=production`) has `OWNER_EMAILS` empty: the config check refuses, since nobody could open the health page or review videos.
- `AUTH_URL`/site address is not https or not instik.online in production: refused with the setting named.
- Deleting an account while a Stripe webhook for it is in flight: the late event must not recreate personal data or an access grant.
- A learner deletes their account while signed in on two devices: both sessions end.
- An owner deletes a creator who has videos in review or a payout not yet marked paid: the screen warns and lists them, the owner must confirm, and unpaid amounts stay recorded.
- A learner requests data download twice in a minute: allowed, but limited to prevent abuse.
- A learner with a payment dispute or refund in progress deletes: the subscription is cancelled, Stripe keeps all payment and dispute records, and the confirmation explains this.
- The health page when no webhook has ever arrived (a fresh live setup): shows "never", not an error.
- A very large data export: it must still finish and download reliably for a heavy user.
- An invite or video link shared before legal pages exist: nothing breaks; placeholders are used.
- Search crawler requests a draft video or creator page by address: it gets not-found and no content.

## Requirements *(mandatory)*

### Functional Requirements

**Config check**
- **FR-001**: The app MUST refuse to start when a required setting is missing or malformed, and the message MUST name each offending setting and the problem, and MUST NOT include any setting's value or part of it.
- **FR-002**: In production (the Vercel production environment only; preview and local runs keep today's lighter rules and accept test keys) the app MUST refuse to start if the Stripe key is a test key, if `BILLING_LIVE=true` is not set, if the Stripe webhook secret is missing, or if `OWNER_EMAILS`, the site address, the sender address, or the Mux and Blob settings needed for launch are missing; billing and Mux, which are optional in development, become required in production.
- **FR-003**: In every mode the app MUST refuse `BILLING_LIVE=true` with a non-live key and a live key without `BILLING_LIVE=true`.
- **FR-004**: The site address in production MUST be an https address on instik.online, and the email sender MUST be on instik.online.
- **FR-005**: The check MUST run for the build/deploy as well, so a bad setting fails the deployment rather than the first visitor.

**Owner health page**
- **FR-006**: There MUST be an owner-only page showing, for Stripe (with test or live mode), Mux, Resend, the database, the Stripe webhook and the Mux webhook: configured or not, reachable or not where it can be checked cheaply, and when each last received an event.
- **FR-007**: The page MUST show no secret, key (including partial), connection string or webhook secret, and MUST be unavailable to non-owners on the server.
- **FR-008**: Last-event times MUST come from events actually received and recorded (not from a manual button), and a service never heard from shows "never".
- **FR-009**: The page MUST show the overall status ("All set" or what is missing) in plain words, and a link to the runbook.

**Error pages and logging**
- **FR-010**: There MUST be a friendly not-found page and a friendly error page (including for failures in the root layout) in the Instik design and voice, each with a way back, and the error page MUST offer "Try again" and show a short reference.
- **FR-011**: Server errors MUST be logged with time, route, error kind and the same short reference, and MUST NOT log emails, names, user ids that are directly identifying outside the app, session or auth tokens, request bodies, secrets or connection strings.
- **FR-012**: Technical detail MUST NOT reach the browser in production.

**Legal and trust pages**
- **FR-013**: There MUST be pages for Privacy policy, Terms of service, Refund and cancellation policy, and Imprint/contact, each with its own address, title and description.
- **FR-014**: Each page's wording MUST be editable by an owner without a code change, held outside the page layout, with a flag for "approved" and a last-updated date.
- **FR-015**: Until a page is approved, it MUST show a clear placeholder notice, and the initial wording MUST be clearly marked placeholder, not presented as legal advice.
- **FR-016**: The four pages MUST be linked from the footer; Terms and Privacy from sign-up; Terms, Privacy and Refund from the checkout start.
- **FR-017**: The refund page MUST agree with how billing behaves today (cancel any time, access to the end of the paid period, no pro-rata refunds unless the owner decides otherwise) and say clearly where that is a placeholder.

**GDPR**
- **FR-018**: A signed-in learner MUST be able to download their personal data from settings in a readable, portable file, available immediately, containing only their own data: profile, languages and level, preferences, hours and manual time, rhythm days, comprehension answers, waitlist entries and their Subscription data (status, plan, period dates; never card data). Instik keeps no local payment records; payments and invoices live in Stripe and are not part of the file.
- **FR-019**: A signed-in learner MUST be able to delete their own account from settings after an explicit confirmation that states what is removed and what is kept.
- **FR-020**: Deletion MUST first cancel any active subscription; if that cannot be done, the deletion MUST NOT proceed and the learner is told so.
- **FR-021**: Deletion MUST remove or anonymise all personal data and learning data (profile, email, name, picture, sign-in links, linked sign-in accounts, sessions, languages and levels, preferences, hours, manual time, rhythm, answers, waitlist entries) and end every session.
- **FR-022**: Stripe is the payment record; Instik has no local payment table. Deletion MUST cancel the subscription, remove Instik's link to the Stripe customer, and delete the local Subscription data. Deletion MUST NEVER delete the customer in Stripe, so invoices stay available for accounting. Counted views needed for creator earnings MUST be kept with all identity removed (their learner link is cleared by deletion), so they cannot be linked back to the person.
- **FR-023**: Creator earnings, closed months and payouts MUST be unchanged by any account deletion. The append-only earnings records are never modified; they rely on the existing clearing of the person link. A deleted creator keeps a tombstone user record with no email, name or picture (so earnings and payouts keep their reference) and has no way to sign in.
- **FR-024**: Creator accounts MUST NOT be self-deletable; their settings explain how to ask Instik. Owners MUST have full control over every account: from the owner panel they can export, delete, pause and resume any learner or creator account, subject to FR-019 to FR-023, and every such action MUST be recorded with the acting owner and time.
- **FR-024a**: Owners MUST have full control over everything else the product manages (content and its status, creators and invitations, access grants, earnings and revenue, legal pages, content requests), and every owner-only action MUST be checked on the server.
- **FR-025**: Deletion and export MUST be recorded as an event without personal data (time and kind only).
- **FR-026**: After deletion, late events from the payment provider MUST NOT recreate personal data or access.

**Cookies**
- **FR-027**: The privacy page MUST list every cookie the site sets (name, purpose, duration, essential or not), and a check MUST fail if a cookie set by the site is not on the list.
- **FR-028**: While all cookies are essential, no consent banner is shown and the privacy page says so, and that no advertising or cross-site tracking is used.

**Security**
- **FR-029**: Every response MUST carry a content security policy, strict transport security, a framing restriction, a referrer policy and a content-type sniffing restriction, tuned so all features of the site keep working.
- **FR-030**: Rate limits MUST apply to sign-in and magic link requests (Google sign-in is limited at its entry action), the billing start, portal and return routes, the owner earnings refresh and data export, per visitor or account, with a calm message and wait time when exceeded, and MUST NOT affect normal use.
- **FR-031**: If the rate limit store is unavailable, learner sign-in and checkout MUST still work and the failure MUST be logged.

**SEO and sharing**
- **FR-032**: Every public page MUST have a unique title and description in Instik voice.
- **FR-033**: The sitemap MUST list public pages, legal pages, live hosts and the public preview pages of live (Approved) videos only; robots MUST allow the public preview pages and exclude owner, creator, settings, sign-in, onboarding, invite, billing and API paths and the gated watch, roadmap and done routes.
- **FR-034**: Owner, creator, settings, sign-in, onboarding and invite pages MUST be marked not indexable on the pages themselves.
- **FR-035**: Home, library and video preview pages MUST have share images (a video's uses its thumbnail), and videos that are not live (Draft, Uploading, Processing, In review, Changes requested, Rejected, REMOVED) MUST expose nothing: no preview, no image, no sitemap entry.

**Emails**
- **FR-036**: Sign-in and billing emails MUST be sent from an instik.online address, in the brand look and voice, with a plain-text version.
- **FR-037**: Sign-in emails MUST say the link expires and can be ignored; billing emails MUST NOT duplicate the payment provider's receipts.

**Runbook**
- **FR-038**: `docs/launch.md` MUST exist and cover every item in User Story 9, written so that each step names where to click or run and what a correct result looks like.

**Free videos and levels**
- **FR-039**: A video is free if and only if it is among the first three live videos of its level in that level's order; all others need full access. The per-video free/full setting MUST be removed, and every access decision (player, library, locked cards, sitemap and share previews) MUST use this rule.
- **FR-040**: The free set MUST be derived, never stored by hand, so that reordering, moving to another level, removal, rejection, unpublishing and creator deletion update it automatically and consistently everywhere, immediately.
- **FR-041**: Owners MUST be able to order the videos within each level; a new live video goes to the end of its level.
- **FR-042**: Only live (Approved) videos count toward the first three, and non-live videos stay invisible to learners as before (constitution VIII).
- **FR-043**: Existing videos' stored free/full settings MUST be migrated without loss: order is set from current data so no live video disappears and the free set is the first three per level.

**Roadmap levels**
- **FR-044**: Each language MUST have seven levels, L1 to L7, with an hours threshold each, stored per language in the database and editable by owners; Egyptian Arabic starts as L1 0h, L2 40h, L3 120h, L4 240h, L5 480h, L6 800h, L7 1200h.
- **FR-045**: Thresholds MUST validate as L1 = 0 and strictly increasing, and edits MUST be recorded with who and when.
- **FR-046**: The Roadmap page, hours card and Done for today MUST show levels from these thresholds and call the thresholds estimates.
- **FR-047**: The existing roadmap levels, descriptions, onboarding level pick, library filter and video levels MUST be checked against the table and changed to the seven levels; learners MUST be placed by hours only and videos mapped as in User Story 11, without losing hours.
- **FR-048**: The product.md and constitution wording on stages, internal levels and languages as data files MUST be updated before implementation, since seven levels replace the four stages.
- **FR-049**: Every live video MUST have a public preview page (title, thumbnail, description, level, host, and whether it is free or needs full access, from the derived free set) with a "Sign in to watch" button. The preview is crawlable and has its own title, description and share image. Watching stays gated: the watch route still requires sign-in, only signed-in watching is counted, and the preview never plays video. A video that is not live returns not-found (404) at its preview address.

### Key Entities

- **Legal page**: one of four kinds; wording, approved flag, last-updated date, who changed it.
- **Cookie list**: the documented set of cookies with purpose and duration.
- **Health signal**: per service, when it last received an event and whether it is configured.
- **Deletion record**: time and kind only, no personal data.
- **Anonymised counted-view records**: existing counted views with the learner link cleared; no local payment records exist (Stripe is the record).
- **Tombstone creator**: a deleted creator's user record with no email, name or picture, kept so earnings and payouts keep their reference.
- **Level**: one of seven per language, with its hours threshold.
- **Video order**: each live video's place within its level.
- **Rate limit window**: short-lived counter per visitor or account and action.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In 100% of tried bad launch setups (each missing/malformed required setting, test keys in production, mismatched live flag) the app refuses to start and names the problem, and 0 messages contain a setting's value.
- **SC-002**: An owner can tell whether every outside service is working within 10 seconds of opening one page.
- **SC-003**: A learner can download their data in under 1 minute and delete their account in under 2 minutes from settings, and after deletion 0 identifying fields remain in any stored record about them.
- **SC-004**: Creator earnings and closed months are identical before and after any learner deletion.
- **SC-005**: All four legal pages are reachable in one click from every page footer, and from sign-up and checkout, and 100% of unapproved pages show the placeholder notice.
- **SC-006**: A scan of every page (signed out, learner, creator, owner) shows all required security headers present, with 0 broken features (video, checkout, Google sign-in, fonts).
- **SC-007**: A burst of 30 requests to each limited endpoint in 1 minute is limited, while a learner's normal session never meets a limit.
- **SC-008**: 0 owner, creator, settings or non-live video addresses are indexable or in the sitemap.
- **SC-009**: A shared home, library or video link shows a branded preview on at least the common messaging and social apps.
- **SC-010**: The cookies observed on a full browse equal the cookies listed, with 0 unlisted.
- **SC-011**: A person new to the project completes `docs/launch.md` including the smoke test without outside help, in a single sitting.
- **SC-012**: No log entry in a forced-failure test contains an email, token, secret or connection string.
- **SC-013**: In any level, a free learner can watch exactly the first three live videos and none other, and after any reorder, removal or move the free set is correct on the next page load with no manual step.
- **SC-014**: The Roadmap shows seven levels whose thresholds match the table for 100% of levels, labelled as estimates, and an owner edit appears everywhere in under 1 minute.
- **SC-015**: 0 learners lose hours and 0 live videos become unreachable in the move from four stages to seven levels.

## Assumptions

- The public video preview page lives at `/videos/<language>/<slug>` (the language is in the address, constitution IV); the gated watch route stays under `/learn/<language>/watch/...`. The preview page needs a design (listed in the design list in `docs/design/README.md`).
- Seven levels replace the four stages (decided by the owner); the owner orders videos within each level. This changes product.md and constitution II, IV and VIII (levels in learner copy, languages as data), so those are amended before implementation.
- Spec 018 (subtitles showing Arabic and Franco) is a later spec, not part of this one.
- Level display names beyond "L1 to L7" are left to the design; thresholds are provisional estimates until real data exists.
- Scope follows the brief; legal wording itself and analytics beyond Vercel's built-in are out of scope. Instik is operated from the EU, so GDPR applies, and the launch language is Egyptian Arabic with an English interface.
- Legal text is stored in the database and editable from an owner-only page, so the owner can paste lawyer-approved wording later; this owner page is an owner-only utility screen under constitution VI (recorded in `docs/design/README.md` afterwards). Learner-facing screens added here (legal pages, the data and deletion section of settings, error pages) need approved designs under VI; they are built from existing design components and the design must be confirmed before implementation.
- `docs/product.md` does not yet list launch readiness; under constitution I it must be updated with a short "Launch readiness" section (these screens and behaviours) before implementation.
- Data download is a single file made on request (not emailed), available only to the signed-in learner.
- Creators are not self-deletable at launch; they ask Instik. Owners have full control over every account and all content. The owner role comes from the configured owner list, so removing an owner is done there. Deleting a creator takes their videos off the site rather than leaving a public face with no owner.
- Anonymising kept records means removing the link to the person, not keeping a hash of their email.
- Rate limits are per visitor address for signed-out actions and per account for signed-in actions, with defaults the owner can tune in the setup but not at runtime.
- Production domain is instik.online; the Vercel preview and local environments keep the lighter development rules.
- Only essential cookies exist today; the check in FR-027 is what keeps that true.
- Payment and video providers' own cookies on their hosted pages are described but not controlled by Instik.
- The existing health of the database is checked by a cheap read; deeper monitoring and alerting are out of scope.
