# Data Model: Production Readiness

New or changed tables (Prisma names indicative).

- **LanguageLevel**: `languageCode`, `level` (1 to 7), `minHours` (int), `updatedAt`, `updatedById?`. Unique (languageCode, level). Rules: level 1 has minHours 0; strictly increasing; a language is not "available" without seven rows. History in **LanguageLevelChange** (who, when, old and new values, append-only).
- **Video** (changed): `stage`/`proposedStage` strings become `level`/`proposedLevel` (int 1 to 7); add `levelOrder` (int); drop `access` and enum `VideoAccess`; add status value `REMOVED` (taken off the site by an owner or creator deletion; invisible to learners; in the existing status history).
- **LearnerLanguage** (changed): `stage` enum becomes `level` (int 1 to 7).
- **LegalPage**: `kind` (PRIVACY, TERMS, REFUNDS, IMPRINT; unique), `body` (markdown), `approved` (bool), `updatedAt`, `updatedById?`.
- **RateLimitHit**: `key` (salted hash), `action`, `createdAt`; index (key, action, createdAt). Pruned lazily.
- **WebhookSeen**: `provider` (STRIPE, MUX), `lastReceivedAt`, `lastOutcome`. One row per provider. No payloads.
- **EmailLog**: `kind`, `sentAt`, `ok`. No addresses.
- **DeletionRecord**: `kind` (SELF, OWNER), `role` (LEARNER, CREATOR), `at`. No identity.
- **No payment table**: Stripe is the payment record. On deletion the Subscription row is deleted and `User.stripeCustomerId` cleared; the Stripe customer is never deleted. `CountedView`, `Payout` and earnings rows are not modified (existing `onDelete: SetNull` clears the person link). `User` gains `deletedAt DateTime?`; a deleted creator is a tombstone (email replaced by a unique placeholder, name and image cleared). `AccessGrantEvent` is deleted with a deleted learner through a trigger exception limited to a transaction-local setting.
- **StripeEvent**: unchanged; used for the health page and for ignoring late events of deleted customers.

State: video `status` gains REMOVED; the free set is derived, never stored.
