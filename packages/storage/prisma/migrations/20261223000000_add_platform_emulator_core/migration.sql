ALTER TABLE "Platform" ADD COLUMN "emulator_core" TEXT;

UPDATE "Platform" SET "emulator_core" = CASE "id"
  WHEN 'NES' THEN 'nes'
  WHEN 'SNES' THEN 'snes'
  WHEN 'N64' THEN 'n64'
  WHEN 'GEN' THEN 'segaMD'
  ELSE "emulator_core"
END;