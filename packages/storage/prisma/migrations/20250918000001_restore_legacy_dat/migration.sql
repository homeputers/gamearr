DO $$
BEGIN
  IF to_regclass('"_GamearrLegacyDat"') IS NOT NULL THEN
    -- A DAT cannot contain two rows with the same canonical name. Keep all
    -- legacy duplicates by assigning each occurrence to its own snapshot.
    CREATE TEMP TABLE snapshots ON COMMIT DROP AS
      SELECT *, 'legacy-' || "platformId" || '-' ||
        row_number() OVER (PARTITION BY "platformId", canonical_name ORDER BY id) AS snapshot
      FROM "_GamearrLegacyDat";
    INSERT INTO "DatFile"(id,"platformId",filename,path,size,sha256,source)
      SELECT DISTINCT snapshot,"platformId",snapshot,'legacy:' || snapshot,0,'','legacy' FROM snapshots;
    INSERT INTO "DatEntry"(id,hash_crc,hash_sha1,canonical_name,region,languages,serial,source,"platformId",dat_file_id)
      SELECT id,hash_crc,hash_sha1,canonical_name,region,coalesce(string_to_array(nullif(languages,''),','),ARRAY[]::text[]),
        serial,source,"platformId",snapshot FROM snapshots;
    DROP TABLE "_GamearrLegacyDat";
  END IF;
END $$;
