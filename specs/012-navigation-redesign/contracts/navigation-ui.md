# UI Contract: Navigation

Reference designs: `docs/design/NavDesktop.dc.html`, `docs/design/NavPhone.dc.html`.

## Breakpoint

Sidebar from 1024 px (`lg`); below it the top bar and tab bar. Verified at 375 px and 1280 px. Exactly one arrangement is visible; the hidden one is `display: none` so it is not focusable or announced.

## Keyboard order and focus

Skip link, then the visible navigation in DOM order (wide: wordmark, five items, Hours card link, account; phone: wordmark, Hours pill, account, then the five tabs), then main. Every focusable element shows the shared `focus-visible` ring and is at least 44 px tall.

## Landmarks and names

- One visible `nav` named "Main" at any width (the hidden copy has no accessible presence).
- Skip link is the first focusable element and targets `#main`.
- Current item: `aria-current="page"`. Icons: `aria-hidden`.
- Phone fifth tab: visible "How", accessible name "How it works".
- Hours: link named "Hours: <spoken hours>" (existing behaviour); account button named "Your account" with menu role as today.

## Items (order fixed)

| Item | Wide label | Phone label | Destination | Current when |
| --- | --- | --- | --- | --- |
| Library | Library | Library | `/learn/<slug>` | path is exactly that |
| Roadmap | Roadmap | Roadmap | `/learn/<slug>/roadmap` | path is exactly that |
| Hosts | Hosts | Hosts | `/learn/<slug>/hosts` | path is that or below it |
| How it works | How it works | How | `/#how-it-works` | path is `/` |
| Pricing | Pricing | Pricing | `/pricing` | path is `/pricing` |

`<slug>` is the language in the URL, else the default language.

## Wide layout (from NavDesktop)

256 px white sidebar, hairline right border, 24/16 px padding, sticky full height. Top to bottom: wordmark, items, flexible space, Hours card (ring, "Hours", hours; empty goal slot), account (photo + name). Signed out: "Sign in" in place of the account; no Hours card.

## Phone layout (from NavPhone)

- Top bar: white, hairline bottom border, 14/16 px padding; wordmark left; Hours pill (26 px ring + hours) and 36 px round photo right. Signed out: "Sign in", no pill.
- Goal strip: white band under the top bar for "Today"; takes no space while empty.
- Tab bar: white, hairline top border, five equal tabs, 22 px icons, 11 px labels; current tab has a coral-tint pill behind the icon and ink label, others slate. Bottom padding respects the device safe area.

## Content area

Takes the remaining width; footer is inside it and never covered. On phones the page has bottom padding equal to the tab bar height.

## Not in this contract

Creator and owner panel layouts; the daily goal bar's contents and logic.
