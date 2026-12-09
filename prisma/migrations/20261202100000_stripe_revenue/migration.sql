-- Spec 16: Stripe revenue. Where a month's figures came from (source, mode, fetch time), the Stripe lines they are made of, and the record
-- of a source switch. New columns are nullable or defaulted, so every existing row stays valid; nothing is back-filled from Stripe.

-- CreateEnum
CREATE TYPE "StripeMode" AS ENUM ('LIVE', 'TEST');

-- CreateEnum
CREATE TYPE "RevenueLineKind" AS ENUM ('PAYMENT', 'REFUND', 'DISPUTE', 'FEE');

-- CreateEnum
CREATE TYPE "RevenueLineStatus" AS ENUM ('COUNTED', 'SKIPPED', 'LEFT_OUT', 'LATE');

-- AlterTable
ALTER TABLE "MonthlyRevenue" ADD COLUMN     "fetchedAt" TIMESTAMP(3),
ADD COLUMN     "leftOutCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "mode" "StripeMode",
ADD COLUMN     "skippedCount" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "RevenueAdjustment" ADD COLUMN     "mode" "StripeMode",
ADD COLUMN     "relatesToMonth" TEXT,
ADD COLUMN     "stripeRef" TEXT;

-- AlterTable
ALTER TABLE "EarningsMonth" ADD COLUMN     "fetchedAt" TIMESTAMP(3),
ADD COLUMN     "lastRefreshAttemptAt" TIMESTAMP(3),
ADD COLUMN     "mode" "StripeMode",
ADD COLUMN     "source" "RevenueSourceKind";

-- CreateTable
CREATE TABLE "RevenueLine" (
    "id" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "mode" "StripeMode" NOT NULL,
    "stripeId" TEXT NOT NULL,
    "chargeRef" TEXT,
    "invoiceRef" TEXT,
    "kind" "RevenueLineKind" NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "grossCents" INTEGER NOT NULL,
    "vatCents" INTEGER NOT NULL,
    "feeCents" INTEGER NOT NULL,
    "currency" TEXT NOT NULL,
    "status" "RevenueLineStatus" NOT NULL,
    "reason" TEXT,

    CONSTRAINT "RevenueLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RevenueSourceSwitch" (
    "id" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "fromSource" "RevenueSourceKind" NOT NULL,
    "toSource" "RevenueSourceKind" NOT NULL,
    "byId" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "discardedCurrency" TEXT,
    "discardedGrossCents" INTEGER,
    "discardedVatCents" INTEGER,
    "discardedFeesCents" INTEGER,
    "discardedRefundsCents" INTEGER,
    "discardedMode" "StripeMode",
    "discardedFetchedAt" TIMESTAMP(3),

    CONSTRAINT "RevenueSourceSwitch_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RevenueLine_month_occurredAt_idx" ON "RevenueLine"("month", "occurredAt");

-- CreateIndex
CREATE UNIQUE INDEX "RevenueLine_mode_stripeId_key" ON "RevenueLine"("mode", "stripeId");

-- CreateIndex
CREATE INDEX "RevenueSourceSwitch_month_at_idx" ON "RevenueSourceSwitch"("month", "at");

-- CreateIndex
CREATE UNIQUE INDEX "RevenueAdjustment_mode_stripeRef_key" ON "RevenueAdjustment"("mode", "stripeRef");


-- Stripe-sourced rows must say which mode and when; hand-entered rows must not claim either.
ALTER TABLE "MonthlyRevenue" ADD CONSTRAINT "MonthlyRevenue_source_fields_check"
  CHECK (
    ("source" = 'GATEWAY' AND "mode" IS NOT NULL AND "fetchedAt" IS NOT NULL)
    OR ("source" = 'MANUAL' AND "mode" IS NULL AND "fetchedAt" IS NULL)
  );

-- A switch always changes the source.
ALTER TABLE "RevenueSourceSwitch" ADD CONSTRAINT "RevenueSourceSwitch_changes_source_check" CHECK ("fromSource" <> "toSource");
