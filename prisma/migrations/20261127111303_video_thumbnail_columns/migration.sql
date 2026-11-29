-- AlterTable
ALTER TABLE "Video" ADD COLUMN     "thumbnailMoment" INTEGER,
ADD COLUMN     "thumbnailVersion" INTEGER NOT NULL DEFAULT 0;
