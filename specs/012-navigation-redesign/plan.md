# Implementation Plan: Navigation redesign

**Branch**: `012-navigation-redesign` | **Date**: 2026-11-26 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/012-navigation-redesign/spec.md`

## Summary

One `AppNav` component renders the whole navigation. It holds the five items once (a single list plus one tested route-matching function) and lays them out with CSS breakpoints only: a fixed left sidebar from `lg` (1024 px) up, and a slim top bar plus a bottom tab bar below it. There is no second copy of the item, active-state or account logic; the sidebar and the tab bar are two arrangements of the same `NavLinks` list. A single layout, `src/app/(app)/layout.tsx`, renders `AppNav` for every learner and marketing route (and the 404 and invitation pages). The creator and owner panel layouts are not touched. The existing `UserSlot` (session, account menu, Google photo), `HoursPillSlot`/`HoursPill` and the route helpers are reused inside it. Icons are inline stroke SVG components copied from the two designs. Keyboard order, focus styles and `aria-current` are covered by tests, and the result is checked in a real browser at 375 px and 1280 px.

## Technical Context

**Language/Version**: TypeScript (strict), React 19 via Next.js 16.4.5 (App Router, `cacheComponents` on)

**Primary Dependencies**: Next.js, Tailwind (design tokens), Auth.js, existing `hoursStore`. No new runtime dependencies (icons are inline SVG)

**Storage**: N/A (no schema or data changes)

**Testing**: Vitest + Testing Library (jsdom) for route matching, keyboard order, focus classes and `aria-current`; real-browser check at 375 px and 1280 px with the Chrome tools (no new test dependency)

**Target Platform**: Web, desktop and phone browsers from 320 px up

**Project Type**: Single Next.js web app

**Performance Goals**: Items and wordmark in the static shell (no session wait); no layout shift when session-dependent parts arrive

**Constraints**: Contrast 4.5:1, 44 px targets, keyboard and screen reader access (constitution VI); one navigation visible at a time; footer and content never covered

**Scale/Scope**: about 12 new or changed components, 3 layout files, about 10 test files touched

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design.*

| Principle | Status | Note |
| --- | --- | --- |
| I Product source of truth | Pass with action | Navigation is part of the approved screens; `docs/design/README.md` gets the two Nav designs added. Confirm `docs/product.md` has no conflicting navigation rule (task). |
| II Brand behaviours | Pass | Terms Hours, Roadmap, Hosts; no streaks or infinite scroll; footer (the visible end) stays |
| III Honest hours | Pass | Hours card and pill reuse the existing store and formatting; counting untouched |
| IV Multi-language | Pass | Library, Roadmap, Hosts links keep using the language slug from the URL |
| V Arabic first-class | Pass | Navigation is English LTR; page content keeps its own `dir` |
| VI Design fidelity | Pass | Built from tokens and the two approved Nav designs, recorded in the README |
| VII Stack discipline | Pass | Server components for session reads, client only for active state and the account menu; Next.js docs read before coding (task) |
| VIII Content in DB | N/A | |
| IX Quality | Pass | Tests for matching, order, focus, aria-current, signed-out; lint, types, build before merge |
| X Privacy and security | Pass | Session read only through the Data Access Layer; photo URL shown, never logged |
| XI Roles | Pass | Role panels still appear in the account menu from `getActor`; panels keep their own layouts |
| XII Money, XIII Upload | N/A | |

No violations; Complexity Tracking is empty.

## Project Structure

### Documentation (this feature)

```text
specs/012-navigation-redesign/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/navigation-ui.md
├── checklists/requirements.md
└── tasks.md          (created by /speckit-tasks)
```

### Source Code (repository root)

```text
src/
├── app/
│   ├── (app)/layout.tsx             # NEW the single layout: AppFrame (skip link + AppNav + content)
│   ├── (app)/(shell)/layout.tsx     # MOVED + thin: page padding (Container) and shell Footer only
│   ├── (app)/(shell)/...            # MOVED learn, onboarding, settings, sign-in, invite/[token] (URLs unchanged)
│   ├── (app)/(marketing)/layout.tsx # MOVED + thin: MarketingFooter only; pages keep their own full-width sections
│   ├── (app)/(marketing)/...        # MOVED page.tsx, about, pricing, privacy
│   └── not-found.tsx                # uses AppFrame
├── components/shell/
│   ├── AppFrame.tsx                 # NEW SkipLink + AppNav + children
│   ├── AppNav.tsx                   # NEW the one navigation: sidebar (lg+), top bar + tab bar (below lg)
│   ├── nav-items.ts                 # NEW the five items + isCurrent(item, pathname): pure, tested
│   ├── NavIcons.tsx                 # NEW five stroke SVG icon components (aria-hidden)
│   ├── NavLinks.tsx                 # NEW client: renders the items and aria-current for both arrangements
│   ├── HoursCard.tsx                # NEW ring + hours + GoalSlot; same figure as HoursPill
│   ├── GoalSlot.tsx                 # NEW renders nothing until the goal spec
│   ├── UserSlot.tsx                 # REUSED; gains a variant (sidebar: photo + name; top bar: photo only)
│   ├── AccountButton.tsx            # CHANGED: optional name label; menu opens upward in the sidebar
│   ├── HoursPill.tsx, HoursPillSlot.tsx # REUSED as the phone Hours pill
│   └── Header.tsx, MainNav.tsx, ShellFrame.tsx # REMOVED
└── components/marketing/MarketingFrame.tsx, MarketingHeader.tsx, MarketingNav.tsx, LogInSlot.tsx # REMOVED
tests/unit/
├── nav-items.test.ts                # NEW route matching for every item and path
├── AppNav.test.tsx                  # NEW order, focus classes, aria-current, signed-out, breakpoint classes
├── HoursCard.test.tsx               # NEW
├── MainNav.test.tsx                 # REMOVED (covered by the two tests above)
└── UserSlot.test.tsx, AccountButton.test.tsx, route-links.test.tsx # UPDATED
docs/design/README.md                # UPDATED: list NavDesktop and NavPhone
```

**Structure Decision**: one `(app)` route group holds every learner and marketing route and one layout renders `AppNav`. Moving folders between route groups does not change URLs. Two thin nested layouts keep only what really differs (page padding and footer); neither contains navigation. The `(panel)`, creator and owner layouts stay outside it.

## Design Decisions

1. **No duplicated logic**: items, labels, icons, hrefs and the current-item rule live once (`nav-items.ts`, `NavIcons.tsx`, `NavLinks.tsx`). `AppNav` arranges the same `NavLinks` as a vertical list in the sidebar and as tabs in the bar. Only layout classes differ.
2. **Breakpoint**: `lg` (1024 px). Sidebar `hidden lg:flex`; top bar and tab bar `lg:hidden`. 375 px and 1280 px fall clearly on either side. The hidden arrangement is `display: none`, so it is out of the tab order and accessibility tree. Both arrangements are labelled "Main" but only one is ever visible.
3. **Active state**: one pure function `isCurrent(item, pathname)`: Library exact `/learn/<slug>`; Roadmap exact; Hosts and below; How it works on `/`; Pricing exact; none elsewhere. Tested for every item, other languages, trailing paths and unmatched pages.
4. **Reuse**: `UserSlot` keeps its session read, role panels, photo and fallback; `HoursPillSlot` supplies the phone pill; `HoursCard` reads the same store. The account menu is the existing one.
5. **Static shell**: items and wordmark render without waiting; `UserSlot`, hours and the card sit behind `Suspense` with fixed-size neutral fallbacks (no layout shift).
6. **Layout**: sidebar `sticky top-0 h-screen` in a flex row; phone top bar sticky, tab bar fixed, with page bottom padding and the device safe-area inset so the footer is never covered.
7. **Marketing pages**: keep their own `Wrap` sections inside the content area; the old header "Start" button is not carried over (research R9).
8. **Goal slot**: `GoalSlot` renders `null` and sits where the designs show "Today" (card and phone strip).
9. **Keyboard and focus**: DOM order is skip link, the visible navigation (sidebar: wordmark, items, Hours card, account; phone: top bar, then tabs), then main. Every item uses the shared `focus-visible` ring and a 44 px minimum. Tests assert order, focus classes and `aria-current`, and assert the breakpoint classes because jsdom cannot lay out CSS.
10. **Real-browser check**: at 375 px and 1280 px with the Chrome tools, confirm one navigation visible, nothing covered, the account menu fully visible and the focus ring.

## Complexity Tracking

None.
