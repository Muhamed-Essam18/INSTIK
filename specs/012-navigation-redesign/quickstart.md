# Quickstart: validating the navigation redesign

## Prerequisites

`npm install`, `.env` as in the README, `npm run dev`. A Google test account for the photo check.

## Automated

```text
npx vitest run tests/unit/nav-items.test.ts tests/unit/AppNav.test.tsx tests/unit/HoursCard.test.tsx
npx vitest run
npx tsc --noEmit && npx eslint src tests && npm run build
```

Expected: all pass; the build prerenders the landing, pricing, about and privacy pages.

## Manual (see [contracts/navigation-ui.md](contracts/navigation-ui.md))

Run these at both 1280 px and 375 px with the Chrome tools, and keep a screenshot of each.

1. **Wide, signed out** (window 1280 px): open `/`, `/pricing`, `/about`, `/privacy`, `/learn/arabic-egyptian`. Same sidebar everywhere, "Sign in" at the bottom, no Hours card, no old header. How it works is highlighted on `/`, Pricing on `/pricing`, Library on the Library.
2. **Wide, signed in**: sidebar shows the Hours card and your Google photo and name. Scroll a long page: the sidebar stays. Open the account menu: it is fully visible (opens upward).
3. **Phone** (390 px): top bar with wordmark, Hours pill and photo; bottom tab bar with Library, Roadmap, Hosts, How, Pricing. Scroll to the end: the footer is fully above the tab bar. Screen reader name for the fourth tab is "How it works".
4. **Boundary**: resize across 1024 px; only one navigation is ever visible.
5. **320 px**: all five tab labels fit on one line.
6. **Keyboard**: Tab from the top: skip link, then the items in order, with visible focus; Enter on the account button opens the menu; Escape closes it.
7. **Pages**: `/sign-in`, `/onboarding`, `/settings`, an invitation link and a missing URL all show the new navigation.
8. **Panels**: `/creator` and `/owner` look as before, with no new navigation.
9. **Slow data**: throttle the network; the items appear at once and the Hours card and account show placeholders.
10. **Photo fallback**: block `lh3.googleusercontent.com`; the account shows the initial.
