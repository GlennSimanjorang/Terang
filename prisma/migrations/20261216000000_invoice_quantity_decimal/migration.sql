-- Allow fractional line quantities (e.g. 0.5 or 1.5 days) while keeping money in whole rupiah.
ALTER TABLE "InvoiceItem"
  ALTER COLUMN "quantity" SET DATA TYPE DECIMAL(12, 2)
  USING "quantity"::numeric;
