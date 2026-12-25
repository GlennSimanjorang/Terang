-- Add the two fixed template records when a database has fewer than two.
-- The first legacy active issuer is retained as PARATAXIS, matching the old fallback.
UPDATE "Issuer"
SET "templateKey" = 'parataxis'
WHERE "id" = (
  SELECT "id"
  FROM "Issuer"
  WHERE "templateKey" IS NULL AND "isArchived" = false
  ORDER BY "createdAt", "id"
  LIMIT 1
)
AND NOT EXISTS (SELECT 1 FROM "Issuer" WHERE "templateKey" = 'parataxis');

UPDATE "Issuer"
SET "isArchived" = false
WHERE "templateKey" IN ('terang', 'parataxis') AND "isArchived" = true;

INSERT INTO "Issuer" (
  "id", "templateKey", "name", "docCode", "numberPrefix", "defaultTermsDays",
  "accentColor", "paperColor", "isArchived", "createdAt", "updatedAt"
)
SELECT
  'invoice-template-fixed-terang-v2', 'terang', 'TERANG', 'TRG', 'Inv', 7,
  '#0070C0', '#FFFFFF', false, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "Issuer" WHERE "templateKey" = 'terang');

INSERT INTO "Issuer" (
  "id", "templateKey", "name", "docCode", "numberPrefix", "defaultTermsDays",
  "accentColor", "paperColor", "isArchived", "createdAt", "updatedAt"
)
SELECT
  'invoice-template-fixed-parataxis-v2', 'parataxis', 'PARATAXIS', 'PRT', 'INV', 7,
  '#C8FF2E', '#F3F0E8', false, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "Issuer" WHERE "templateKey" = 'parataxis');

-- Blank due dates now stay blank instead of being synthesized from issuer settings.
ALTER TABLE "Invoice" ALTER COLUMN "dueDate" DROP NOT NULL;
