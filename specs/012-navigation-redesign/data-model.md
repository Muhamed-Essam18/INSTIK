# Data Model: Navigation redesign

No database, schema or stored-data changes. The entities are in-memory view types.

## NavItem

| Field | Meaning |
| --- | --- |
| key | `library`, `roadmap`, `hosts`, `how-it-works`, `pricing` (fixed order) |
| label | Full text: Library, Roadmap, Hosts, How it works, Pricing |
| shortLabel | Phone tab text; equals label except How it works, which shows "How" |
| icon | One of five line icons |
| href(slug) | Language-aware for Library, Roadmap, Hosts; `/#how-it-works`; `/pricing` |
| isCurrent(pathname) | Pure rule, see plan decision 2 |

## AccountSummary (from the existing Learner)

| Field | Meaning |
| --- | --- |
| state | `signed-in` or `signed-out` |
| name, email | Name for display (email if no name), shortened with an ellipsis if long |
| image | Google photo URL or null; falls back to the initial when null or when loading fails |
| initial | First letter of the name or email |
| panels | Role panel links from the existing role lookup |

## HoursSummary

Existing totals per language code from the hours store (seconds); shown as hours and minutes and a progress ring of the current hour. Absent for signed-out visitors.

## GoalSlot

Placeholder with no data in this feature. Reserved: Hours card (wide) and a strip under the top bar (phone).
