# Feature Specification: Navigation redesign

**Feature Branch**: `012-navigation-redesign`

**Created**: 2026-11-26

**Status**: Draft

**Input**: User description: "Navigation redesign. Read docs/design/NavDesktop.dc.html and NavPhone.dc.html first. Every learner and marketing page uses one fixed navigation with the same items everywhere: Library, Roadmap, Hosts, How it works, Pricing, each with a line icon; the current page is highlighted. Wide screens: left sidebar with wordmark, items, then the Hours card and the account (Google photo and name); signed-out visitors see Sign in instead of the account and no Hours card. Phones: bottom tab bar with the same five items and a slim top bar with wordmark, Hours pill and account. Old top headers removed. Creator and owner panels keep their own dark sidebars. Out of scope: the daily goal bar's logic; leave a slot for it in the Hours card."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The same navigation on every page (Priority: P1)

A visitor or learner moves between the landing page, the Library, Roadmap, Hosts, pricing and other learner pages and always finds the same five items in the same order, each with a line icon. The item for the page they are on is clearly highlighted.

**Why this priority**: One consistent navigation is the point of the redesign; everything else builds on it.

**Independent Test**: Open each learner and marketing page and check that the navigation shows Library, Roadmap, Hosts, How it works and Pricing in that order with icons, and that the right one is highlighted.

**Acceptance Scenarios**:

1. **Given** any learner or marketing page, **When** it loads, **Then** the navigation shows the same five items in the same order, each with a line icon and a text label.
2. **Given** the learner is on the Library, **When** they look at the navigation, **Then** Library is highlighted and no other item is.
3. **Given** the learner is on a host's page, **When** they look at the navigation, **Then** Hosts is highlighted.
4. **Given** the learner is on a page that is not one of the five items (for example Settings or a video), **When** they look at the navigation, **Then** no item is falsely highlighted.
5. **Given** the learner is inside one language's pages, **When** they choose Library, Roadmap or Hosts, **Then** they go to that language's page; elsewhere they go to the default language's page.

---

### User Story 2 - Wide-screen sidebar with Hours and account (Priority: P1)

On a wide screen the navigation is a fixed left sidebar. It shows the wordmark at the top, the five items, and at the bottom the Hours card and the account (Google photo and name). The page content sits beside it and scrolls on its own while the sidebar stays in place.

**Why this priority**: Wide screens are the main way the product is used for study sessions.

**Independent Test**: On a wide window, sign in with a Google account and check the sidebar's three zones, and scroll a long page to confirm the sidebar stays put.

**Acceptance Scenarios**:

1. **Given** a signed-in learner on a wide screen, **When** any page loads, **Then** the sidebar shows the wordmark, the five items, the Hours card and the account with their photo and name.
2. **Given** a signed-in learner with no photo or a photo that fails to load, **When** the sidebar shows, **Then** the account shows their initial in place of the photo.
3. **Given** a signed-out visitor on a wide screen, **When** a page loads, **Then** the sidebar shows "Sign in" in place of the account and shows no Hours card.
4. **Given** a long page, **When** the visitor scrolls, **Then** the sidebar stays visible and in place.
5. **Given** the Hours card, **When** it shows, **Then** it has a reserved place for the daily goal bar, which stays empty until that feature is built.
6. **Given** the account area, **When** the learner activates it, **Then** the same account menu as today opens (panels for their role, Settings, Sign out).

---

### User Story 3 - Phone tab bar and slim top bar (Priority: P1)

On a phone the navigation is a bottom tab bar with the same five items and icons, plus a slim top bar with the wordmark, the Hours pill and the account (photo only, no name). Under the top bar is a reserved strip for the daily goal bar ("Today", minutes so far), empty until that feature is built.

**Why this priority**: Many learners are on phones; without it the sidebar would not fit.

**Independent Test**: Open the site in a phone-sized window and check the bottom bar, the top bar and that content is never hidden behind either.

**Acceptance Scenarios**:

1. **Given** a phone-sized screen, **When** any learner or marketing page loads, **Then** a bottom tab bar shows the five items with icons and labels, with the current one highlighted.
2. **Given** a signed-in learner on a phone, **When** the page loads, **Then** the top bar shows the wordmark on the left and, on the right, the Hours pill (a small progress ring and the hours, for example "12h 40m") and the account as a round photo (the initial when there is no photo).
3. **Given** a signed-out visitor on a phone, **When** the page loads, **Then** the top bar shows the wordmark and "Sign in", with no Hours pill and no daily goal strip.
4. **Given** a long page on a phone, **When** the visitor reaches the end, **Then** the last content and the footer are fully visible above the tab bar.
5. **Given** the window is resized across the wide/phone boundary, **When** it crosses, **Then** exactly one of the two navigations is shown, never both.
6. **Given** the tab bar, **When** an item is current, **Then** its icon sits on a soft coral pill and its label is dark; the other items have grey icons and labels.
7. **Given** a screen reader, **When** it reads the tab bar, **Then** the tab whose short label is "How" is announced as "How it works".
8. **Given** the daily goal strip has nothing to show, **When** the page loads, **Then** it takes no space.

---

### User Story 4 - Old headers are gone, panels are untouched (Priority: P2)

The old top headers on the landing page, the Library and every other learner or marketing page are removed, so no page has a second, different navigation. The creator and owner panels keep their own dark sidebars exactly as they are.

**Why this priority**: Removes the inconsistency the redesign exists to fix, but depends on the new navigation being in place.

**Independent Test**: Visit the landing, pricing, privacy, about, Library, Roadmap, Hosts, Settings and onboarding pages and confirm there is no old top header; visit the creator and owner panels and confirm they look as before.

**Acceptance Scenarios**:

1. **Given** any learner or marketing page, **When** it loads, **Then** there is no old top header or second navigation.
2. **Given** the creator or owner panel, **When** it loads, **Then** it shows its own dark sidebar and not the new navigation.
3. **Given** the sign-in, onboarding and invitation pages, **When** they load, **Then** they show the new navigation as the other learner pages do.

---

### User Story 5 - Keyboard and screen reader access (Priority: P2)

Someone using a keyboard or a screen reader can skip the navigation, reach every item in a sensible order, and hear which item is current.

**Why this priority**: Accessibility is a standing requirement of the product.

**Independent Test**: Tab through a page from the top: the skip link comes first, then the navigation items in order; the current item is announced as current.

**Acceptance Scenarios**:

1. **Given** a page loads, **When** the visitor presses Tab first, **Then** the skip link appears and moves focus to the main content.
2. **Given** the navigation, **When** the visitor tabs through it, **Then** each item shows a visible focus ring and is at least 44 px tall.
3. **Given** a screen reader, **When** it reads the navigation, **Then** it is announced as the main navigation and the current item is marked as the current page; icons are decorative and not read.

---

### Edge Cases

- A long name or email in the account area is shortened with an ellipsis and never pushes the layout wider.
- A very narrow phone (320 px) still shows all five tab labels on one line without overflowing; the tab for How it works uses the short label "How".
- A short window height still shows the Hours card and account, with the item list scrolling if it must.
- The Hours or session data loads slowly or fails: the navigation items and wordmark still appear at once, and the Hours card shows a neutral placeholder instead of an error.
- The Hours card for a language the learner has not started shows zero hours, as the current pill does.
- The landing page keeps its own cream sections; the navigation must stay readable and must not cut them off.
- Right-to-left Arabic text inside page content does not flip the navigation.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Every learner and marketing page MUST show one shared navigation with exactly five items in this order: Library, Roadmap, Hosts, How it works, Pricing.
- **FR-002**: Each item MUST have a line icon and a text label, and the icon MUST be hidden from assistive technology.
- **FR-003**: The item for the current page MUST be highlighted visually and marked as the current page for assistive technology; pages that match no item MUST highlight none, except that the landing page highlights How it works.
- **FR-004**: On wide screens the navigation MUST be a fixed left sidebar with, from top to bottom, the wordmark (linking to the landing page), the five items, the Hours card and the account.
- **FR-005**: The sidebar MUST stay in place while the page content scrolls.
- **FR-006**: For a signed-in learner the account MUST show their Google profile photo and name, falling back to their initial when there is no photo or it fails to load, and MUST open the existing account menu (role panels, Settings, Sign out).
- **FR-007**: For a signed-out visitor the account position MUST show a "Sign in" link and the Hours card MUST NOT appear.
- **FR-008**: The Hours card MUST show the learner's hours for the current language as today's Hours pill does, honouring the honest-hours rules, and MUST contain a reserved, empty place for the daily goal bar.
- **FR-009**: On phones the navigation MUST be a bottom tab bar with the same five items, icons and highlighting, and a slim top bar with the wordmark, the Hours pill (progress ring and hours) and the account as a round photo or initial; signed out, the top bar shows "Sign in" and no Hours pill. The tab for How it works MUST show the short label "How" and keep the accessible name "How it works". The current tab's icon MUST sit on a soft coral pill.
- **FR-009a**: Under the phone top bar there MUST be a reserved strip for the daily goal bar, shown only when that feature supplies content and taking no space otherwise.
- **FR-010**: Exactly one of the sidebar and the phone bars MUST be shown at any width; the breakpoint MUST be the same for both.
- **FR-011**: Page content and the footer MUST never be covered by the sidebar, the top bar or the tab bar.
- **FR-012**: The old top headers on the landing page, Library and all other learner and marketing pages MUST be removed so navigation never differs between pages.
- **FR-013**: The creator and owner panels MUST keep their own dark sidebars unchanged and MUST NOT show the new navigation.
- **FR-014**: Library, Roadmap and Hosts MUST link to the language the learner is currently in, or to the default language elsewhere; How it works MUST go to the landing page's How it works section; Pricing MUST go to the pricing page.
- **FR-015**: The skip link MUST remain the first focusable element, and every item and control MUST be keyboard operable with a visible focus ring and a touch target of at least 44 px.
- **FR-016**: The navigation items and wordmark MUST appear without waiting for the learner's session or hours; the session-dependent parts MUST show a neutral placeholder until ready.
- **FR-017**: All learner-facing text MUST follow the brand voice and the learner-facing terms (Hours, Roadmap, Hosts); no internal level names appear.
- **FR-018**: The daily goal bar's logic is out of scope; this feature only reserves its place.

### Key Entities *(include if feature involves data)*

- **Navigation item**: a label, a line icon, a destination (language-aware for Library, Roadmap and Hosts) and a rule for when it counts as current.
- **Account summary**: the signed-in learner's name, photo (optional) and initial, or the signed-out "Sign in" state.
- **Hours summary**: the learner's hours for the current language, shown in the Hours card or the Hours pill.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: On 100% of learner and marketing pages, the navigation shows the same five items in the same order, with the correct one highlighted when the page matches an item.
- **SC-002**: No learner or marketing page contains a second, older top header or navigation.
- **SC-003**: A visitor can reach any of the five destinations from any page in one action.
- **SC-004**: At every width from 320 px up, exactly one navigation form is visible and no content is hidden behind it or cut off horizontally.
- **SC-005**: A keyboard-only user can skip the navigation, reach all five items and the account, and see where focus is at every step.
- **SC-006**: The navigation items appear in the first view of a page without waiting for account or hours data.
- **SC-007**: The creator and owner panels look and behave exactly as before this feature.

## Assumptions

- The reference designs are `docs/design/NavDesktop.dc.html` and `docs/design/NavPhone.dc.html`; the phone requirements above were checked against the phone design.
- The phone design shows the daily goal strip filled ("Today, 12 of 20 min"); that content and its logic belong to the separate goal spec, and this feature only reserves the strip.
- Per the constitution, the approved designs are recorded in `docs/design/README.md`.
- "Wide screens" means desktop and large tablets; the exact breakpoint is chosen to match the design.
- Sign-in, onboarding, invitation and settings pages count as learner pages and use the new navigation.
- The footer stays; only headers are removed.
- The account menu, the Hours pill's behaviour and the Google photo handling already exist and are reused unchanged.
- The Hours card and Hours pill show the same figures; only their presentation differs.
- The daily goal bar's logic, data and look are a separate spec.
