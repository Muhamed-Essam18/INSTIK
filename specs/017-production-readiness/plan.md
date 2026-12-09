# Implementation Plan: Production Readiness

**Branch**: `017-production-readiness` | **Date**: 2026-12-09 | **Spec**: [spec.md](spec.md)

## Summary

Make Instik safe to launch at instik.online: a stricter production config check, an owner health page, friendly errors with safe logs, editable legal pages, learner data export and account deletion (plus owner control of any account), security headers and rate limits, SEO and share images, branded emails, and a launch runbook. Two product changes ride along: free videos become "first three of each level by owner order" (replacing the per-video flag), and the four stages become seven levels with per-language, owner-editable hour thresholds stored in the database. Approach: extend what exists (`src/lib/env.ts`, `src/instrumentation.ts`, `src/proxy.ts`, the `SignInAttempt` throttle, `StripeEvent`, `sitemap.ts`, `robots.ts`), keep rules in pure tested modules, and add a small number of tables. See [research.md](research.md).

## Technical Context

**Language/Version**: TypeScript (strict), Node on Vercel
**Primary Dependencies**: Next.js 16.4.5 (App Router, `cacheComponents`), React 19.3, Auth.js v5 beta, Prisma 7 + `@prisma/adapter-pg`, Stripe 23, `@mux/mux-node`, Zod 4. No new runtime dependency planned (rate limits reuse the database table; emails reuse the existing Resend path).
**Storage**: PostgreSQL on Neon (Prisma). New tables in [data-model.md](data-model.md).
**Testing**: Vitest (`tests/unit`, `tests/fixtures`, `tests/helpers`); pure modules get unit tests; role and deletion rules get tests including cross-role attempts.
**Target Platform**: Vercel (Node runtime) + Neon + Stripe + Mux + Resend
**Project Type**: single Next.js web app
**Performance Goals**: no added visible latency on pages; export finishes in seconds for a heavy learner; free-set lookup is one indexed query per level.
**Constraints**: No secret or personal data in logs or on the health page; webhook signatures stay verified; Neon pooled connections; static/PPR pages keep working (CSP choice in research R3).
**Scale/Scope**: launch scale (hundreds to low thousands of learners); ~14 owner and learner screens touched.

## Constitution Check

*Gate evaluated before research and again after design.*

| Principle | Status |
|---|---|
| I Product source of truth | Done: `docs/product.md` amended on 2026-12-09; add the "Launch readiness" section (task T003) before implementation. |
| II Brand behaviours | Pass: constitution 2.2.0 makes the seven levels learner-facing; thresholds stay "estimates". Error and delete copy follows brand voice. |
| III Honest hours | Pass: hours untouched; migration keeps all hours; counting module unchanged. |
| IV Multi-language | Pass: 2.2.0 stores level thresholds per language in the database, editable by the owner. |
| V Arabic first-class | Pass: no change. |
| VI Design fidelity | **Action**: learner screens need approved designs: legal pages, settings "Your data" section and delete confirmation, error and not-found pages, seven-level Roadmap, locked-video prompt, public video preview page. Owner screens (health, legal editor, levels, video order, accounts) use the owner-utility exception and are recorded in `docs/design/README.md`. |
| VII Stack discipline | Pass: no new service; Next docs read for CSP, error files, instrumentation, proxy. |
| VIII Content in DB | Pass: 2.2.0 makes free access derived (first 3 per level by owner order); new `REMOVED` status stays invisible to learners; previews return 404 for non-live videos. |
| IX Quality | Pass: tests per module; lint, typecheck, test, build before merge. |
| X Privacy and security | Core of this spec. Server-side checks, schema validation, no secrets client-side. |
| XI Roles | Pass: owner actions inside the Data Access Layer; creators cannot self-delete; tests for creator reaching another account. |
| XII Money | Pass: deletion keeps payment records and counted views, never changes closed months. |
| XIII Direct upload | Pass: untouched; deleting a creator removes Mux assets via the existing gateway. |

**Gate result**: passes. The constitution amendments are done; remaining gates are the design confirmations and the product.md "Launch readiness" section.

## Project Structure

### Documentation

```text
specs/017-production-readiness/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── routes.md
│   └── config.md
└── tasks.md   (next: /speckit-tasks)
```

### Source Code (repository root)

```text
prisma/migrations/<ts>_production_readiness/        # tables, level migration, free-flag removal
src/
├── instrumentation.ts                              # extend: production config rules, onRequestError logging
├── proxy.ts                                        # extend: security headers on all routes
├── lib/
│   ├── env.ts                                      # production rules (test keys, owners, https, sender)
│   ├── log.ts                                      # safe server logger (allow-list fields, error reference)
│   ├── health/                                     # service status reads (owner only)
│   ├── legal/                                      # legal page reads, writes, placeholder text
│   ├── privacy/                                    # export + deletion service, cookie list
│   ├── ratelimit/                                  # generic window limiter on a table; fails open
│   ├── levels/                                     # replaces hours/stages.ts rules for 7 levels
│   ├── access/free-set.ts                          # pure: first three per level
│   └── seo/                                        # metadata helpers, share image data
├── app/
│   ├── error.tsx, global-error.tsx, not-found.tsx
│   ├── (app)/(marketing)/{privacy,terms,refunds,imprint}/
│   ├── (app)/(shell)/settings/                     # "Your data" section
│   ├── (app)/(marketing)/videos/[language]/[slug]/     # public preview page + share image (live videos only)
│   ├── (app)/(shell)/learn/[language]/opengraph-image   # library share image
│   ├── (panel)/owner/{health,legal,levels,accounts}/
│   └── api/privacy/export/                         # throttled (billing routes and earnings refresh are throttled in place)
├── components/ (legal, settings/DataSection, owner/*, errors/*, roadmap/LevelList)
└── emails/                                         # branded sign-in and billing templates
tests/unit/... (config, free-set, levels, ratelimit, deletion, export, cookies, headers, sitemap)
docs/launch.md                                      # runbook
```

**Structure Decision**: single Next.js app; keep the Data Access Layer pattern (`src/lib/<area>`), owner screens under `(panel)/owner`, no new package.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|---|---|---|
| Constitution amendments (II, IV, VIII) | Owner decided seven levels replace four stages, thresholds in DB, free derived from order | Keeping four stages contradicts the decision; hiding levels contradicts "L1 to L7" on the roadmap |
| Owner screens without designs | VI exception for owner-only utility screens | Waiting for designs would block launch for screens no learner sees |
| Database-backed rate limiter | Reuses Neon and the existing throttle pattern; no new vendor | An external limiter (Upstash) adds a service and a secret for launch-scale traffic |
