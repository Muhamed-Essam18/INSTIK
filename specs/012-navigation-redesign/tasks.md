---
description: "Task list for Navigation redesign"
---

# Tasks: Navigation redesign

**Input**: Design documents in `/specs/012-navigation-redesign/` (plan.md, spec.md, research.md, data-model.md, contracts/navigation-ui.md, quickstart.md)

**Prerequisites**: Specs 1 to 11 applied. Designs: `docs/design/NavDesktop.dc.html` and `docs/design/NavPhone.dc.html` (read both before T006 and T011).

**Tests**: Included (constitution IX; the plan requires tests for route matching, keyboard order, focus styles and `aria-current`). Tests live in `tests/unit/`. jsdom cannot lay out CSS, so breakpoint behaviour is asserted through classes and checked in a real browser at 375 px and 1280 px (Final Phase).

**Organization**: By user story in priority order. One shared navigation is built in Foundational and US1 because every story arranges the same `NavLinks` list.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1 to US5 as in spec.md (US1 same navigation everywhere, US2 wide sidebar with Hours and account, US3 phone bars, US4 old headers removed and panels untouched, US5 keyboard and screen reader access)
- Before writing Next.js code read the relevant guides in `node_modules/next/dist/docs/01-app/` (layouts and pages, route groups, `Suspense` with `usePathname` under `cacheComponents`), as `AGENTS.md` requires.
- Pages and components that read the session render behind `<Suspense>` with a fixed-size neutral fallback, as `UserSlot` and `HoursPillSlot` do today.
- Colours, sizes and spacing come from Tailwind tokens (`docs/design-tokens.json`); coral is a fill, never small text (constitution VI). Every focusable element uses the shared `focus-visible` style from `src/app/globals.css` and is at least 44 px tall.
- Moving folders between route groups does not change URLs. Use `git mv` so history follows.

## Phase 1: Setup

- [X] T001 [P] Confirm `docs/product.md` has no navigation rule that conflicts with this spec (constitution I). If it names a header or top navigation, update that wording to "one fixed navigation (sidebar on wide screens, tab bar on phones)". Keep wording short and in the file's style.
- [X] T002 [P] Record the two new designs in `docs/design/README.md`: add `NavDesktop.dc.html` (Sidebar navigation, desktop) and `NavPhone.dc.html` (Phone navigation) to the screens table, and a one-line note that they replace the per-page headers.
- [X] T003 [P] Ask the user whether to delete the stray untracked archive `docs/17 · Sidebar navigation (desktop)-html.zip` (its contents are already in `docs/design/`). Delete it only if they say yes; otherwise leave it and do not stage it.

---

## Phase 2: Foundational (blocks all stories)

**Purpose**: the single list of items, the one matching function, the icons, the shared renderer and the single layout, with the old frames still in place until US4.

**⚠️ CRITICAL**: no user story work starts before this phase is done.

- [X] T004 Create `src/components/shell/nav-items.ts` (pure, no React): `type NavKey = "library" | "roadmap" | "hosts" | "how-it-works" | "pricing"`; `navItems` in this fixed order with `label` ("Library", "Roadmap", "Hosts", "How it works", "Pricing"), `shortLabel` (the same except "How" for how-it-works), `href(slug)` using `libraryPath`, `roadmapPath`, `hostsPath`, `howItWorksPath()` and `pricingPath()` from `src/lib/routes.ts`; and `isCurrent(key, pathname)`: library = exactly `/learn/<slug>` (an optional trailing slash is allowed), roadmap = exactly `/learn/<slug>/roadmap`, hosts = `/learn/<slug>/hosts` or any path below it, how-it-works = exactly `/`, pricing = exactly `/pricing`, never anything else (a video page, Settings, `/about`, `/privacy` match nothing). Use `languageSlugFromPathname` for the slug. Learner-facing words only: Hours, Roadmap, Hosts (constitution II).
- [X] T005 [P] Create `tests/unit/nav-items.test.ts`: the five items in order with the right labels and the short label "How"; `href` for the default language and for another language slug; `isCurrent` true only for the matching item across `/`, `/learn/arabic-egyptian`, `/learn/arabic-egyptian/roadmap`, `/learn/arabic-egyptian/hosts`, `/learn/arabic-egyptian/hosts/omar`, `/pricing`; false for `/learn/arabic-egyptian/watch/at-the-cafe`, `/settings`, `/sign-in`, `/about`, `/privacy`, `/pricingx`, `/learn/arabic-egyptian/roadmapx`; exactly one item (or none) is current for any path.
- [X] T006 [P] Create `src/components/shell/NavIcons.tsx`: five stroke SVG components `LibraryIcon`, `RoadmapIcon`, `HostsIcon`, `HowItWorksIcon`, `PricingIcon`, each copying the paths from `docs/design/NavPhone.dc.html` (24×24 viewBox, `fill="none"`, `stroke="currentColor"`, stroke width 2, round caps and joins, `aria-hidden="true"`, `size` prop defaulting to 22). Do not add an icon library.
- [X] T007 Create `src/components/shell/NavLinks.tsx` (client): reads `usePathname()`, computes the slug as `MainNav` does today (`languageSlugFromPathname(pathname) ?? defaultSlug`), and renders the five items from `navItems` as `Link`s with their icon and label, setting `aria-current="page"` on the current one and none on the others. A `variant` prop (`"sidebar"` or `"tabs"`) changes only classes: sidebar = row with icon left and full label, 44 px minimum height, current item on `bg-coral-tint` with ink text, others slate; tabs = column with a 22 px icon on a pill (`bg-coral-tint` when current), 11 px label from `shortLabel`, equal width. For the tabs variant add `aria-label="How it works"` to the fifth link (accessible name stays complete). Export `NavLinksFallback` (same links, no current marker) for the `Suspense` fallback, as `MainNavFallback` is used today.
- [X] T008 Create `src/components/shell/GoalSlot.tsx`: a server component that renders `null`, with a short comment that the daily goal spec fills it. Create `src/components/shell/HoursCard.tsx` (client, reads the same `hoursStore` as `HoursPill`, via the same `initialTotals` props contract): a card showing the 32 px progress ring, "Hours" caption and `formatHours` figure (text sizes from `docs/design/NavDesktop.dc.html`), linking to the Roadmap for the current language with `aria-label="Hours: <spoken hours>"` using `spokenHours`; `<GoalSlot />` sits under the figure. Neutral "—" while the total is unknown, as `HoursPill` does. Extract the shared ring and figure logic to a small helper next to `HoursPill.tsx` if the markup is nearly identical instead of copying it. Add a `HoursCardSlot` (server, in `src/components/shell/HoursPillSlot.tsx`) that renders the card for a signed-in learner with `getHoursByLanguage` and `null` for a signed-out visitor.
- [X] T009 [P] Create `tests/unit/HoursCard.test.tsx`: shows the formatted hours and the accessible name for known totals; shows "—" with the neutral name when totals are unknown; links to the current language's Roadmap; renders no goal content while `GoalSlot` is empty; the slot renders nothing for a signed-out visitor.
- [X] T010 Extend `src/components/shell/UserSlot.tsx` and `src/components/shell/AccountButton.tsx` (reuse, do not fork). `UserSlot` takes `variant: "sidebar" | "bar"`. Signed in: pass `name` (the learner's name, else their email) to `AccountButton`; the `sidebar` variant shows the photo (or initial) with the name beside it, truncated with an ellipsis and never wider than the sidebar, the `bar` variant shows the photo only at 36 px. Signed out: a "Sign in" link to `signInPath()` styled to fit its place (full-width row in the sidebar, text link in the bar), 44 px high. `AccountButton` gets optional `name` and `menuPlacement` (`"below"` default, `"above"` for the sidebar so the menu is never cut off at the bottom of the screen); everything else (menu, keyboard handling, sign-out cleanup, photo fallback, role panels) is unchanged. Keep the exported `initialFor`. Update `tests/unit/UserSlot.test.tsx` and `tests/unit/AccountButton.test.tsx` for the new props and the signed-out link without breaking the existing cases.
- [X] T011 Create `src/components/shell/AppNav.tsx` (server component) as the one navigation, composing only existing pieces so no logic is duplicated: (a) a sidebar `<aside>`/`nav`, `hidden lg:flex`, `sticky top-0 h-screen w-64` white with a hairline right border: wordmark link to `landingPath()`, `NavLinks variant="sidebar"` inside `Suspense` with `NavLinksFallback`, a flexible spacer, `HoursCardSlot` in `Suspense` (fixed-height neutral fallback), then `UserSlot variant="sidebar"` in `Suspense` (fixed-size fallback); (b) a phone top bar, `lg:hidden sticky top-0`: wordmark left, `HoursPillSlot` and `UserSlot variant="bar"` right, with the signed-out state showing only the Sign in link; (c) a goal strip under the top bar rendering `<GoalSlot />` (takes no space while empty); (d) a phone tab bar, `lg:hidden fixed inset-x-0 bottom-0` white with a hairline top border and `pb-[env(safe-area-inset-bottom)]`, containing `NavLinks variant="tabs"`. Sizes, spacing and colours follow `contracts/navigation-ui.md`. Each arrangement is a `nav` labelled "Main"; only one is ever visible because the other is `display: none`.
- [X] T012 Create `src/components/shell/AppFrame.tsx`: `<SkipLink />`, then a flex row with `<AppNav />` and a content column (`min-w-0 grow`, `pb` equal to the tab bar height below `lg` so nothing is covered) holding `children`. DOM order: skip link, navigation, content.
- [X] T013 Create `src/app/(app)/layout.tsx` rendering `<AppFrame>{children}</AppFrame>`. Do not move any route yet.

**Checkpoint**: `AppFrame` exists and is unit-testable; no route uses it yet.

---

## Phase 3: User Story 1 - The same navigation on every page (Priority: P1) 🎯 MVP

**Goal**: every learner and marketing route shows the one navigation with the right item highlighted.

**Independent Test**: open `/`, `/pricing`, `/about`, `/privacy`, `/learn/arabic-egyptian`, `/learn/arabic-egyptian/roadmap`, `/learn/arabic-egyptian/hosts`, `/settings`, `/sign-in`, `/onboarding`, an invitation link and a missing URL: the same five items in the same order, the matching one highlighted, none highlighted on the unmatched pages.

- [X] T014 [US1] Move the route groups with `git mv`: `src/app/(shell)` to `src/app/(app)/(shell)`, `src/app/(marketing)` to `src/app/(app)/(marketing)`, and `src/app/invite` to `src/app/(app)/(shell)/invite` (URLs unchanged). Then update every path that names the old folders: `tests/unit/CheckEmail.test.tsx`, `tests/unit/dal-boundary.test.ts` (the `src/app/(shell)/` prefix), `tests/unit/landing-waitlist.test.tsx` (two places), `tests/unit/no-passwords.test.ts` (three entries), `tests/unit/public-pages-static.test.ts` (the `(marketing)` and `(shell)/learn/...` entries). Search the repository for `app/(shell)`, `app/(marketing)` and `app/invite` (excluding `specs/` and `.claude/`) to catch any other reference, and for `@/app/(shell)` and `@/app/(marketing)` imports.
- [X] T015 [US1] Replace `src/app/(app)/(shell)/layout.tsx` with a thin nested layout: `Container as="main" id="main" tabIndex={-1} className="grow py-space-12 focus:outline-none"` around the children, followed by the shell `Footer` (hosts and pricing links as `ShellFrame` passes them today). No navigation in it.
- [X] T016 [US1] Replace `src/app/(app)/(marketing)/layout.tsx` with a thin nested layout: `<main id="main" tabIndex={-1} className="grow focus:outline-none">{children}</main>` followed by `MarketingFooter`. No navigation in it. Confirm the landing page's sections keep their full width (they use `Wrap` inside the content column) and that the `scroll-mt-4` anchor for `#how-it-works` still lands below nothing sticky on wide screens and below the sticky phone top bar on phones (raise the offset on `src/components/marketing/HowItWorks.tsx` if the top bar would cover the heading).
- [X] T017 [US1] Update `src/app/not-found.tsx` to render its message inside `<AppFrame>` with the same padded `main` and footer as the shell layout, instead of `ShellFrame`.
- [X] T018 [P] [US1] Create `tests/unit/AppNav.test.tsx` (part 1): render `AppNav` with a mocked pathname, signed-in and signed-out session mocks (as `UserSlot.test.tsx` does) and check that both arrangements list the five items in order with the right hrefs, that exactly the matching item has `aria-current="page"` for each pathname in T005's list, and that no item does on `/settings`.
- [X] T019 [US1] Update `tests/unit/route-links.test.tsx` to render pages inside `AppFrame` instead of `ShellFrame` and `MarketingFrame`, keep its existing link and path assertions, and add that the Library, Roadmap and Hosts links point at the language in the URL.

**Checkpoint**: every route shows the new navigation (the old headers are still referenced by dead files until US4 deletes them; the routes no longer render them).

---

## Phase 4: User Story 2 - Wide-screen sidebar with Hours and account (Priority: P1)

**Goal**: at 1024 px and up the sidebar shows wordmark, items, Hours card and account, stays in place, and handles signed-out visitors.

**Independent Test**: at 1280 px, signed in with Google: sidebar zones in order, long pages scroll while the sidebar stays; signed out: "Sign in" and no Hours card.

- [X] T020 [US2] Review `AppNav` against `docs/design/NavDesktop.dc.html` at 1280 px in the browser (Chrome tools): width 256 px, padding 24/16, hairline border, spacing, type sizes, current-item pill, Hours card layout, account row. Fix any difference using tokens. Confirm the sidebar stays put on a long page (`sticky top-0 h-screen`) and that on a short window the item list scrolls rather than hiding the Hours card or account (`overflow-y-auto` on the items region).
- [X] T021 [P] [US2] Add to `tests/unit/AppNav.test.tsx`: signed in shows the Hours card and the account with name; photo shown when `image` is set and the initial when not or on load error (reuse the `AccountButton` cases); a long name is truncated (the label has the `truncate` class); signed out shows a "Sign in" link to `/sign-in` and no Hours card; the sidebar has the classes `hidden` and `lg:flex` and is `sticky`.
- [X] T022 [US2] Verify the account menu opens upward from the sidebar, is fully on screen at 1280×720 and at the lowest window height the sidebar supports, and that Escape and arrow keys still work (`AccountButton` menu tests plus a new case for `menuPlacement="above"` in `tests/unit/AccountButton.test.tsx`).

**Checkpoint**: the wide experience is complete.

---

## Phase 5: User Story 3 - Phone tab bar and slim top bar (Priority: P1)

**Goal**: below 1024 px the top bar, goal strip slot and tab bar replace the sidebar and nothing is covered.

**Independent Test**: at 375 px: top bar (wordmark, Hours pill, round photo), five tabs with the current one on a coral pill, last content and footer above the tab bar, only one navigation visible; at 320 px all five labels fit on one line.

- [X] T023 [US3] Review the phone arrangement against `docs/design/NavPhone.dc.html` at 375 px and 320 px in the browser: top bar padding 14/16, 24 px wordmark, 26 px ring pill and 36 px photo, tab sizes (22 px icons, 11 px labels, current pill), hairline borders, safe-area padding. Fix differences using tokens. Make sure the footer and last content clear the tab bar (content column bottom padding) and the `#how-it-works` anchor is not hidden behind the sticky top bar.
- [X] T024 [P] [US3] Add to `tests/unit/AppNav.test.tsx`: the top bar and tab bar have `lg:hidden`; the top bar shows the wordmark, the Hours pill and the account (photo only, no name) when signed in, and the wordmark with Sign in and no pill when signed out; the tab bar's fifth link has visible text "How" and accessible name "How it works"; the current tab has the coral-tint pill class and the others do not; the content column has the bottom padding class that clears the tab bar.
- [X] T025 [US3] Confirm that exactly one of the two arrangements is visible across 320, 375, 768, 1023, 1024 and 1280 px by loading `/learn/arabic-egyptian` in the browser and checking the computed `display` of each `nav` landmark (the hidden one is `none`); record the result in the PR description.

**Checkpoint**: phone experience complete; US1 to US3 form the full feature.

---

## Phase 6: User Story 4 - Old headers are gone, panels are untouched (Priority: P2)

**Goal**: no learner or marketing page has an old header; creator and owner panels look exactly as before.

**Independent Test**: no `header` with the old navigation on any learner or marketing page; `/creator` and `/owner` unchanged.

- [X] T026 [US4] Delete the replaced files: `src/components/shell/Header.tsx`, `src/components/shell/MainNav.tsx`, `src/components/shell/ShellFrame.tsx`, `src/components/marketing/MarketingFrame.tsx`, `src/components/marketing/MarketingHeader.tsx`, `src/components/marketing/MarketingNav.tsx`, `src/components/marketing/LogInSlot.tsx`, and `tests/unit/MainNav.test.tsx` (covered by `nav-items.test.ts` and `AppNav.test.tsx`). Then remove anything now unused (for example `headerButton` in `src/components/marketing/buttons.ts`, the `nav` entries in `src/lib/marketing/copy.ts` that only the old header read, and `StartCta` if nothing else uses it) after checking each with a search; keep what other pages still use. Run the type check to catch leftovers.
- [X] T027 [P] [US4] Add a test (in `tests/unit/AppNav.test.tsx` or a new `tests/unit/no-old-headers.test.ts`) that reads the rendered learner and marketing pages (as `route-links.test.tsx` does) and asserts there is exactly one element with `aria-label="Main"` that is visible per arrangement and no `header` landmark containing a second navigation.
- [X] T028 [P] [US4] Add `tests/unit/panels-untouched.test.ts`: the files `src/app/(panel)/layout.tsx`, `src/app/(creator)/creator/layout.tsx` and the owner layout do not import `AppNav`, `AppFrame`, `NavLinks` or `UserSlot`, and `(panel)` and `(creator)` are not inside `(app)`. Confirm `/creator` and `/owner` render as before by running the existing `tests/unit/panel-pages.test.tsx` and `CreatorNav.test.tsx`, `OwnerNav.test.tsx`.
- [X] T029 [US4] Check that the sign-in, check-email, error, onboarding and invitation pages render correctly inside the new content column: the invitation page no longer supplies its own `Container` and `main` (it now inherits the shell layout's), so remove that duplicate wrapper from `src/app/(app)/(shell)/invite/[token]/page.tsx` and keep its `Suspense`; update `tests/unit/InvitePage.test.tsx` if it asserts the old wrapper.

**Checkpoint**: one navigation everywhere; panels unchanged.

---

## Phase 7: User Story 5 - Keyboard and screen reader access (Priority: P2)

**Goal**: skip link first, logical tab order, visible focus, announced current page and names.

**Independent Test**: Tab from the top at 1280 px and 375 px: skip link, then the navigation in order, with a visible ring on each.

- [X] T030 [P] [US5] Add to `tests/unit/AppNav.test.tsx` (keyboard and accessibility): the skip link is the first focusable element and points at `#main`; the DOM order of focusable elements in the wide arrangement is wordmark, Library, Roadmap, Hosts, How it works, Pricing, Hours card, account; in the phone arrangement it is wordmark, Hours pill, account, then the five tabs; every link and the account button have the `min-h-11` (44 px) class and the shared focus-visible class or style; `aria-current="page"` is present only on the current item; icons are `aria-hidden`; each visible navigation is a `nav` named "Main"; the Hours links keep their "Hours: …" names and the account button keeps "Your account".
- [X] T031 [US5] Check the shared `:focus-visible` rule in `src/app/globals.css` gives a clearly visible ring on the white sidebar, on the coral-tint current pill and on the tab bar (contrast of at least 3:1 against both backgrounds). If a pill or the white background hides it, add a ring utility on the nav item classes in `NavLinks.tsx`; do not remove the browser outline.
- [X] T032 [US5] Keyboard pass in the browser at 1280 px and 375 px: Tab through the whole header region, open the account menu with Enter, move with arrow keys, close with Escape and confirm focus returns to the account button; confirm the skip link jumps to main content and that the hidden arrangement is never reachable by Tab.

---

## Final Phase: Polish and cross-cutting

- [X] T033 Run `npx vitest run`, `npx tsc --noEmit`, `npx eslint src tests` and `npm run build`; fix everything they report. The build must still prerender the landing, pricing, about, privacy, Library and Hosts pages as `public-pages-static.test.ts` expects.
- [X] T034 Run through `quickstart.md` in a real browser with the Chrome tools at 1280 px and at 375 px (steps 1 to 10), saving a screenshot of each. Include the slow-network step (items appear first, Hours card and account show placeholders without layout shift) and the blocked-photo step (initial shown).
- [X] T035 [P] Update the older specs that name the removed headers only where they would mislead: add a one-line note to `specs/001-app-foundation-shell/plan.md` and `specs/006-marketing-pages/plan.md` that the headers were replaced by spec 12's navigation. Do not rewrite their history.
- [X] T036 Final review against `spec.md`: walk FR-001 to FR-018 and SC-001 to SC-007 and tick each with the test or browser check that proves it; note the single open risk (no "Start" button outside the landing page, research R9) in the PR description.

---

## Dependencies and order

- Phase 1 tasks are independent and can run first.
- Phase 2 blocks everything. Within it: T004 first; T005 and T006 in parallel with it; T007 needs T004 and T006; T008 and T009 can follow in parallel with T007; T010 is independent of T007 to T009; T011 needs T007, T008 and T010; T012 then T013.
- US1 (Phase 3) needs Phase 2; T014 must precede T015 to T017; T018 and T019 follow T014.
- US2 and US3 need US1's layout and can proceed in parallel (different parts of `AppNav`, different test blocks, but they share `AppNav.tsx` and `AppNav.test.tsx`, so serialise edits to those files).
- US4 needs US1 (routes no longer import the old frames); do T026 only after T014 to T017 are green.
- US5 needs US2 and US3 for the full order checks; T030 can start once T011 exists.
- Final Phase last.

## Parallel examples

- Setup: T001, T002, T003 together.
- Foundational: T005, T006 and T009 together once T004 exists.
- After the checkpoint: T021 (US2 tests) with T024 (US3 tests) if written into separate describe blocks.
- US4: T027 and T028 together.

## Implementation strategy

- **MVP**: Phases 1 to 3 (T001 to T019) give the new navigation on every page with correct highlighting, using the sidebar and phone layouts as built in Foundational. US2 and US3 then tighten each layout against the designs and add their tests; US1 alone is not releasable without T011 because the navigation is one component, so ship US1 to US3 together.
- Deliver in this order: Foundational, US1, US2 and US3, US4 (delete the old files), US5, Polish. Commit after each phase with the suite green.
