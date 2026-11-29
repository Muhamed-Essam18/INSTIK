-- CreateEnum
CREATE TYPE "ThumbnailSlot" AS ENUM ('CREATOR', 'OWNER', 'WAITING');

-- CreateEnum
CREATE TYPE "ThumbnailEventKind" AS ENUM ('ADDED', 'REPLACED', 'REMOVED', 'MOMENT_SET', 'APPROVED', 'DECLINED');

-- CreateTable
CREATE TABLE "VideoThumbnail" (
    "id" TEXT NOT NULL,
    "videoId" TEXT NOT NULL,
    "slot" "ThumbnailSlot" NOT NULL,
    "url" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "bytes" INTEGER NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "addedById" TEXT,
    "addedByLabel" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VideoThumbnail_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ThumbnailEvent" (
    "id" TEXT NOT NULL,
    "videoId" TEXT NOT NULL,
    "kind" "ThumbnailEventKind" NOT NULL,
    "slot" "ThumbnailSlot",
    "momentSeconds" INTEGER,
    "actorId" TEXT,
    "actorLabel" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ThumbnailEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "VideoThumbnail_videoId_idx" ON "VideoThumbnail"("videoId");

-- CreateIndex
CREATE UNIQUE INDEX "VideoThumbnail_videoId_slot_key" ON "VideoThumbnail"("videoId", "slot");

-- CreateIndex
CREATE INDEX "ThumbnailEvent_videoId_createdAt_idx" ON "ThumbnailEvent"("videoId", "createdAt");

-- AddForeignKey
ALTER TABLE "VideoThumbnail" ADD CONSTRAINT "VideoThumbnail_videoId_fkey" FOREIGN KEY ("videoId") REFERENCES "Video"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VideoThumbnail" ADD CONSTRAINT "VideoThumbnail_addedById_fkey" FOREIGN KEY ("addedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ThumbnailEvent" ADD CONSTRAINT "ThumbnailEvent_videoId_fkey" FOREIGN KEY ("videoId") REFERENCES "Video"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ThumbnailEvent" ADD CONSTRAINT "ThumbnailEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
