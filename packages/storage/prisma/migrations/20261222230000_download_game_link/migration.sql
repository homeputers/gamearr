ALTER TABLE "Download" ADD COLUMN "gameId" TEXT;
ALTER TABLE "Download" ADD COLUMN "platformId" TEXT;
ALTER TABLE "Download" ADD COLUMN "title" TEXT;
ALTER TABLE "Download" ADD COLUMN "importedAt" TIMESTAMP(3);
ALTER TABLE "Download" ADD COLUMN "review" JSONB;
ALTER TABLE "Download" ADD CONSTRAINT "Download_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "Game"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "Download_gameId_platformId_idx" ON "Download"("gameId", "platformId");
