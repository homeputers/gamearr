ALTER TABLE "Artifact" ALTER COLUMN size TYPE BIGINT,
  ADD COLUMN "matchSource" TEXT NOT NULL DEFAULT 'filename',
  ADD COLUMN available BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "modifiedAt" TIMESTAMP(3);
UPDATE "Artifact" a SET "matchSource" = CASE
  WHEN g.provider = 'file' THEN 'filename'
  WHEN g.provider IN ('rawg','igdb','tgdb') THEN 'manual'
  ELSE 'dat' END
FROM "Release" r JOIN "Game" g ON g.id=r."gameId" WHERE r.id=a."releaseId";
ALTER TABLE "Download" ADD COLUMN "libraryId" TEXT REFERENCES "Library"(id) ON DELETE RESTRICT,
  ADD COLUMN "torrentHash" TEXT;
UPDATE "Download" SET "torrentHash"=lower(payload->>'hash');
