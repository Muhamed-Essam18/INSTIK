# Research: Navigation redesign

No open NEEDS CLARIFICATION items. Decisions below.

## R1 Where the navigation lives
- **Decision**: one layout, `src/app/(app)/layout.tsx`, renders the navigation for every learner and marketing route. The existing `(shell)` and `(marketing)` folders move inside `(app)` (URLs do not change) and keep thin nested layouts for page padding and the footer only. `invite/[token]` moves into `(shell)`; `not-found.tsx` uses the same `AppFrame`.
- **Rationale**: the requirement is that navigation never differs; one composition point makes that structural. Today the invitation page has no frame at all.
- **Alternatives**: a root-layout navigation (rejected: the creator and owner panels must not show it and would need opt-outs); keeping two frames with a shared component (rejected: easy to drift).

## R2 Switching sidebar and phone bars
- **Decision**: one `AppNav` with one item list and one `NavLinks` renderer, arranged by CSS only (`hidden lg:flex` sidebar; `lg:hidden` top bar and tab bar). The hidden arrangement is `display: none`, so it is out of the accessibility tree and tab order.
- **Rationale**: no JavaScript media query, no hydration flash, works with the static shell.
- **Alternatives**: one DOM rearranged by CSS (rejected: the layouts differ too much); `matchMedia` in JS (rejected: flash and extra client code).

## R3 Active item
- **Decision**: a pure function over the pathname (see plan). Library, Roadmap and Hosts derive the language slug from the path or use the default. The landing page marks How it works; other pages mark nothing (assumption accepted by the user).
- **Alternatives**: highlight by scroll position for How it works (rejected: out of scope, needs observers).

## R4 Hours card and pill
- **Decision**: reuse the existing hours store, `formatHours` and `spokenHours`. The pill stays as is (phone top bar); the HoursCard is a larger presentation of the same figure with the empty goal slot. Signed-out visitors get neither.
- **Alternatives**: one component with a size prop (acceptable at implementation if the markup is nearly identical).

## R5 Account slot
- **Decision**: reuse `UserSlot` and extend `AccountButton` with an optional name label (sidebar: photo and name; top bar: photo only). The menu opens upward from the sidebar so it is not cut off. Signed out shows a Sign in link in the same place.
- **Rationale**: keeps the tested menu, keyboard handling, sign-out cleanup and photo fallback.

## R6 Icons
- **Decision**: inline SVG line icons copied from the designs (`aria-hidden`), no icon library.
- **Rationale**: constitution VII needs a stated reason for new dependencies; five icons do not justify one.

## R7 Phone tab labels
- **Decision**: the fifth tab shows "How" with `aria-label="How it works"`; the other labels are visible text.

## R8 Next.js specifics to check before coding
- With `cacheComponents` the navigation keeps reading the session behind `Suspense`, and `usePathname` needs the fallback pattern `MainNav` uses today.
- Read `node_modules/next/dist/docs/` (route groups, `Suspense` with `usePathname`, layouts) before writing code (AGENTS.md).

## R9 Old marketing "Start" button
- **Decision**: not carried over; the landing hero and final call to action already lead to onboarding, and the requested signed-out sidebar shows only "Sign in".
- **Risk**: fewer sign-up entry points on non-landing marketing pages. Recorded for the owner to review.
