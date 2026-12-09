# Contracts: Routes and Interfaces

| Route | Who | Behaviour |
|---|---|---|
| `GET /privacy`, `/terms`, `/refunds`, `/imprint` | public | Legal page body or placeholder plus notice; title and description set; indexable |
| `GET /owner/health` | owner | Per-service configured / mode / last event; no secrets; non-owners get not-found |
| `GET/POST /owner/legal` | owner | Edit body, approve flag; validates kind and length; records who and when |
| `GET/POST /owner/levels` | owner | Edit seven thresholds per language; validates L1 = 0 and strictly increasing |
| `GET/POST /owner/videos/order` | owner | Reorder a level; consistent order, last save wins |
| `GET/POST /owner/accounts/[id]` | owner | Export, delete, pause, resume any learner or creator; confirmation; records actor |
| `GET /api/privacy/export` | signed-in learner | JSON download of own data; 5 per hour; 429 with wait time |
| `POST` settings delete action | signed-in learner | Confirm word; cancel subscription first; refuse creators/owners with explanation |
| `/billing/start`, `/billing/portal` | signed-in | Throttled (10 per account per hour); terms, privacy and refund links shown before checkout |
| `/billing/return` | signed-in | Throttled (20 per account per 10 minutes) |
| Sign-in and magic-link actions (`src/lib/auth/actions.ts`) | public | Throttled; Google OAuth is limited at its entry action, the Auth.js callback is not separately limited; calm "please wait" with seconds |
| Earnings refresh action (`src/lib/earnings/actions.ts`) | owner | Throttled per owner on top of the existing cooldown |
| `GET /videos/[language]/[slug]` | public | Preview of a live video; "Sign in to watch"; 404 for any non-live video; indexable |
| `GET /sitemap.xml`, `/robots.txt` | public | Public pages, legal pages, live hosts and live video previews only; robots disallows owner, creator, settings, sign-in, onboarding, invite, billing, api and the watch, roadmap and done routes |
| `opengraph-image` for `/`, `/learn/[language]`, `/videos/[language]/[slug]` | public | Branded image; live videos only (thumbnail, title, host) |

Throttle response shape: `{ ok: false, code: "too-many", retryAfterSeconds }`, HTTP 429 for route handlers.
Every response carries the security headers in [config.md](config.md).
