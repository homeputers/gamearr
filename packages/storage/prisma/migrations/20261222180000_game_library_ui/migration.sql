ALTER TABLE "Game" ADD COLUMN "year" INTEGER;
ALTER TABLE "Game" ADD COLUMN "coverUrl" TEXT;
ALTER TABLE "Game" ADD COLUMN "description" TEXT;
ALTER TABLE "Release" ADD COLUMN "platformId" TEXT;

UPDATE "Release" r SET "platformId" = (
  SELECT l."platformId" FROM "Artifact" a
  JOIN "Library" l ON l.id = a."libraryId"
  WHERE a."releaseId" = r.id ORDER BY a.id LIMIT 1
);

CREATE INDEX "Release_platformId_idx" ON "Release"("platformId");
ALTER TABLE "Release" ADD CONSTRAINT "Release_platformId_fkey" FOREIGN KEY ("platformId") REFERENCES "Platform"("id") ON DELETE SET NULL ON UPDATE CASCADE;
