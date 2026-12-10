
-- CreateEnum
CREATE TYPE "LegalKind" AS ENUM ('PRIVACY', 'TERMS', 'REFUNDS', 'IMPRINT');

-- CreateEnum
CREATE TYPE "WebhookProvider" AS ENUM ('STRIPE', 'MUX');

-- CreateEnum
CREATE TYPE "DeletionKind" AS ENUM ('SELF', 'OWNER');

-- AlterEnum
ALTER TYPE "VideoStatus" ADD VALUE 'REMOVED';

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "deletedAt" TIMESTAMP(3);

-- AlterTable (the old column is dropped after the backfill below)
ALTER TABLE "LearnerLanguage" ADD COLUMN "level" INTEGER NOT NULL DEFAULT 1;

-- AlterTable (old stage and access columns are dropped after the backfill below)
ALTER TABLE "Video" ADD COLUMN "level" INTEGER,
ADD COLUMN "levelOrder" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "proposedLevel" INTEGER;

-- CreateTable
CREATE TABLE "LanguageLevel" (
    "id" TEXT NOT NULL,
    "languageCode" TEXT NOT NULL,
    "level" INTEGER NOT NULL,
    "minHours" INTEGER NOT NULL,

    CONSTRAINT "LanguageLevel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LanguageLevelChange" (
    "id" TEXT NOT NULL,
    "languageCode" TEXT NOT NULL,
    "thresholds" JSONB NOT NULL,
    "byId" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LanguageLevelChange_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LegalPage" (
    "id" TEXT NOT NULL,
    "kind" "LegalKind" NOT NULL,
    "body" TEXT NOT NULL DEFAULT '',
    "approved" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedBy" TEXT,

    CONSTRAINT "LegalPage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RateLimitHit" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RateLimitHit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WebhookSeen" (
    "provider" "WebhookProvider" NOT NULL,
    "lastAt" TIMESTAMP(3) NOT NULL,
    "lastKind" TEXT,

    CONSTRAINT "WebhookSeen_pkey" PRIMARY KEY ("provider")
);

-- CreateTable
CREATE TABLE "EmailLog" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ok" BOOLEAN NOT NULL,

    CONSTRAINT "EmailLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeletionRecord" (
    "id" TEXT NOT NULL,
    "kind" "DeletionKind" NOT NULL,
    "role" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DeletionRecord_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LanguageLevel_languageCode_level_key" ON "LanguageLevel"("languageCode", "level");

-- CreateIndex
CREATE INDEX "LanguageLevelChange_languageCode_at_idx" ON "LanguageLevelChange"("languageCode", "at");

-- CreateIndex
CREATE UNIQUE INDEX "LegalPage_kind_key" ON "LegalPage"("kind");

-- CreateIndex
CREATE INDEX "RateLimitHit_key_action_createdAt_idx" ON "RateLimitHit"("key", "action", "createdAt");

-- CreateIndex
CREATE INDEX "RateLimitHit_createdAt_idx" ON "RateLimitHit"("createdAt");

-- CreateIndex
CREATE INDEX "EmailLog_sentAt_idx" ON "EmailLog"("sentAt");

-- CreateIndex
CREATE INDEX "Video_languageCode_level_levelOrder_idx" ON "Video"("languageCode", "level", "levelOrder");


-- Backfill 1: seven levels for Egyptian Arabic (estimates, owner editable).
INSERT INTO "LanguageLevel" ("id","languageCode","level","minHours") VALUES
  ('ll_arz_1','arabic-egyptian',1,0),('ll_arz_2','arabic-egyptian',2,40),('ll_arz_3','arabic-egyptian',3,120),
  ('ll_arz_4','arabic-egyptian',4,240),('ll_arz_5','arabic-egyptian',5,480),('ll_arz_6','arabic-egyptian',6,800),
  ('ll_arz_7','arabic-egyptian',7,1200);

-- Backfill 2: videos. The old four stages keep their names: Hear it is L1, Follow it L3, Understand it L5, Join in L6. Order inside a level follows creation order.
UPDATE "Video" SET "level" = CASE "stage" WHEN 'hear-it' THEN 1 WHEN 'follow-it' THEN 3 WHEN 'understand-it' THEN 5 WHEN 'join-in' THEN 6 END
  WHERE "stage" IS NOT NULL;
UPDATE "Video" SET "proposedLevel" = CASE "proposedStage" WHEN 'hear-it' THEN 1 WHEN 'follow-it' THEN 3 WHEN 'understand-it' THEN 5 WHEN 'join-in' THEN 6 END
  WHERE "proposedStage" IS NOT NULL;
UPDATE "Video" v SET "levelOrder" = r.rn FROM (
  SELECT "id", ROW_NUMBER() OVER (PARTITION BY "languageCode","level" ORDER BY "createdAt","id") - 1 AS rn
  FROM "Video" WHERE "level" IS NOT NULL) r WHERE v."id" = r."id";

-- Backfill 3: learners are placed by hours only (their hours are not touched). Hours = watched seconds plus added minutes.
UPDATE "LearnerLanguage" ll SET "level" = COALESCE((
  SELECT MAX(lv."level") FROM "LanguageLevel" lv
  WHERE lv."languageCode" = ll."languageCode"
    AND lv."minHours" * 3600 <= (
      COALESCE((SELECT SUM(ws."seconds") FROM "WatchSession" ws WHERE ws."userId" = ll."userId" AND ws."languageCode" = ll."languageCode"), 0)
      + 60 * COALESCE((SELECT SUM(mt."minutes") FROM "ManualTime" mt WHERE mt."userId" = ll."userId" AND mt."languageCode" = ll."languageCode"), 0))
), 1);

-- Content requests: the stage slug becomes a level number (same name mapping as videos).
ALTER TABLE "ContentRequest" ADD COLUMN "level" INTEGER NOT NULL DEFAULT 1;
UPDATE "ContentRequest" SET "level" = CASE "stage" WHEN 'hear-it' THEN 1 WHEN 'follow-it' THEN 3 WHEN 'understand-it' THEN 5 WHEN 'join-in' THEN 6 ELSE 1 END;
ALTER TABLE "ContentRequest" ALTER COLUMN "level" DROP DEFAULT;
ALTER TABLE "ContentRequest" DROP COLUMN "stage";

-- Drop the old columns and types.
ALTER TABLE "LearnerLanguage" DROP COLUMN "stage";
ALTER TABLE "Video" DROP COLUMN "access", DROP COLUMN "proposedStage", DROP COLUMN "stage";
DROP TYPE "Stage";
DROP TYPE "VideoAccess";

-- Grant history: a DELETE is also allowed when the deletion service sets the transaction-local setting.
CREATE OR REPLACE FUNCTION "refuse_grant_event_change"() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' AND (
       NOT EXISTS (SELECT 1 FROM "User" WHERE "id" = OLD."userId")
       OR current_setting('app.allow_grant_event_delete', true) = 'on') THEN
    RETURN OLD;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW."byId" IS NULL AND (to_jsonb(NEW) - 'byId') = (to_jsonb(OLD) - 'byId') THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'AccessGrantEvent is append-only: % is not allowed', TG_OP;
END;
$$ LANGUAGE plpgsql;

-- Level threshold history is append-only.
CREATE OR REPLACE FUNCTION "refuse_level_change_edit"() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'LanguageLevelChange is append-only: % is not allowed', TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "LanguageLevelChange_append_only" BEFORE UPDATE OR DELETE ON "LanguageLevelChange"
FOR EACH ROW EXECUTE FUNCTION "refuse_level_change_edit"();

-- Deleting a creator anonymises their name in the two append-only histories. The one allowed edit: actorLabel becomes 'Former host',
-- nothing else changes, and only inside a transaction that sets app.allow_actor_anonymise (the deletion service does).
CREATE OR REPLACE FUNCTION "refuse_status_event_change"() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND current_setting('app.allow_actor_anonymise', true) = 'on'
     AND NEW."actorLabel" = 'Former host'
     AND (to_jsonb(NEW) - 'actorLabel') = (to_jsonb(OLD) - 'actorLabel') THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'VideoStatusEvent is append-only: % is not allowed', TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION "refuse_thumbnail_event_change"() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' AND NOT EXISTS (SELECT 1 FROM "Video" WHERE "id" = OLD."videoId") THEN
    RETURN OLD;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW."actorId" IS NULL AND OLD."actorId" IS NOT NULL
     AND NEW."id" = OLD."id" AND NEW."videoId" = OLD."videoId" AND NEW."kind" = OLD."kind"
     AND NEW."actorLabel" = OLD."actorLabel" AND NEW."createdAt" = OLD."createdAt"
     AND NEW."note" IS NOT DISTINCT FROM OLD."note" AND NEW."slot" IS NOT DISTINCT FROM OLD."slot"
     AND NEW."momentSeconds" IS NOT DISTINCT FROM OLD."momentSeconds" THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND current_setting('app.allow_actor_anonymise', true) = 'on'
     AND NEW."actorLabel" = 'Former host'
     AND (to_jsonb(NEW) - 'actorLabel') = (to_jsonb(OLD) - 'actorLabel') THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'ThumbnailEvent is append-only: % is not allowed', TG_OP;
END;
$$ LANGUAGE plpgsql;
