-- Deployments already using file ownership have nothing to stage.
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM information_schema.columns WHERE table_schema=current_schema()
    AND table_name='DatEntry' AND column_name='dat_file_id') THEN
    CREATE TABLE "_GamearrLegacyDat" AS TABLE "DatEntry";
    DELETE FROM "DatEntry";
  END IF;
END $$;
