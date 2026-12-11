ALTER TABLE "Media" ADD COLUMN "originalFilename" TEXT;
ALTER TABLE "Service" ADD COLUMN "mediaId" TEXT;
CREATE INDEX "Service_mediaId_idx" ON "Service"("mediaId");
ALTER TABLE "Service" ADD CONSTRAINT "Service_mediaId_fkey" FOREIGN KEY ("mediaId") REFERENCES "Media"("id") ON DELETE SET NULL ON UPDATE CASCADE;
