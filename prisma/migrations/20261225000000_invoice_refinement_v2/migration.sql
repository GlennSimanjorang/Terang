-- Non-destructive refinement v2 migration:
-- Keeps legacy Invoice.status, Invoice.taxAmount, Customer, and BankAccount tables intact.

-- Issuer identity/settings fields + fixed template key
ALTER TABLE "Issuer"
  ADD COLUMN IF NOT EXISTS "templateKey" TEXT,
  ADD COLUMN IF NOT EXISTS "ownerName" TEXT,
  ADD COLUMN IF NOT EXISTS "address" TEXT,
  ADD COLUMN IF NOT EXISTS "email" TEXT,
  ADD COLUMN IF NOT EXISTS "contactName" TEXT,
  ADD COLUMN IF NOT EXISTS "contactEmail" TEXT,
  ADD COLUMN IF NOT EXISTS "signatoryName" TEXT,
  ADD COLUMN IF NOT EXISTS "signatoryCity" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "Issuer_templateKey_key" ON "Issuer"("templateKey");

-- Backfill templateKey for existing TERANG / PARATAXIS issuers if recognizable
UPDATE "Issuer"
SET "templateKey" = 'terang'
WHERE "templateKey" IS NULL
  AND (UPPER("docCode") = 'TRG' OR UPPER("name") LIKE '%TERANG%');

UPDATE "Issuer"
SET "templateKey" = 'parataxis'
WHERE "templateKey" IS NULL
  AND (UPPER("docCode") IN ('PRT', 'PTX', 'PRX') OR UPPER("name") LIKE '%PARATAXIS%');

-- Manual customer fields on Invoice + nullable customerId
ALTER TABLE "Invoice"
  ALTER COLUMN "customerId" DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS "customerName" TEXT,
  ADD COLUMN IF NOT EXISTS "customerPic" TEXT,
  ADD COLUMN IF NOT EXISTS "customerAddress" TEXT,
  ADD COLUMN IF NOT EXISTS "customerPhone" TEXT;

-- Backfill manual customer snapshot columns from linked Customer rows
UPDATE "Invoice" i
SET
  "customerName" = COALESCE(i."customerName", c."name"),
  "customerPic" = COALESCE(i."customerPic", c."contactName"),
  "customerAddress" = COALESCE(i."customerAddress", c."address"),
  "customerPhone" = COALESCE(i."customerPhone", c."phone")
FROM "Customer" c
WHERE i."customerId" = c."id"
  AND i."customerName" IS NULL;

-- Frequency fields on InvoiceItem (Total = Qty x Freq x Unit Price)
ALTER TABLE "InvoiceItem"
  ADD COLUMN IF NOT EXISTS "freq" DECIMAL(12, 2),
  ADD COLUMN IF NOT EXISTS "freqUnit" TEXT;

-- Equipment specification items for TERANG template
CREATE TABLE IF NOT EXISTS "InvoiceSpecItem" (
  "id" TEXT NOT NULL,
  "invoiceId" TEXT NOT NULL,
  "order" INTEGER NOT NULL DEFAULT 0,
  "category" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "quantity" DECIMAL(12, 2),
  "unit" TEXT,
  "freq" DECIMAL(12, 2),
  "freqUnit" TEXT,
  CONSTRAINT "InvoiceSpecItem_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "InvoiceSpecItem_invoiceId_order_idx" ON "InvoiceSpecItem"("invoiceId", "order");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'InvoiceSpecItem_invoiceId_fkey'
  ) THEN
    ALTER TABLE "InvoiceSpecItem"
      ADD CONSTRAINT "InvoiceSpecItem_invoiceId_fkey"
      FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
