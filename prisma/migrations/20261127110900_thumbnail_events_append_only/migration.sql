-- Thumbnail history is append-only: refuse any UPDATE or direct DELETE of a thumbnail event, so the rule holds even for code outside the app.
-- Two things are still allowed because they are not edits of history: a person's account going (the actor is set to null) and the video
-- itself going (cascade; a DELETE is let through only when its video no longer exists).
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
  RAISE EXCEPTION 'ThumbnailEvent is append-only: % is not allowed', TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "ThumbnailEvent_append_only"
BEFORE UPDATE OR DELETE ON "ThumbnailEvent"
FOR EACH ROW EXECUTE FUNCTION "refuse_thumbnail_event_change"();
