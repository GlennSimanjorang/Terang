CREATE TYPE "InvoicePricingMode" AS ENUM ('ITEM', 'PACKAGE', 'SECTION');

ALTER TABLE "Invoice"
  ADD COLUMN "pricingMode" "InvoicePricingMode" NOT NULL DEFAULT 'ITEM',
  ADD COLUMN "packagePrice" BIGINT,
  ADD CONSTRAINT "Invoice_package_scope" CHECK (
    ("pricingMode" = 'PACKAGE') = ("packagePrice" IS NOT NULL)
    AND "packagePrice" BETWEEN 0 AND 1000000000000
  );

ALTER TABLE "InvoiceSection"
  ADD COLUMN "sectionPrice" BIGINT CHECK ("sectionPrice" BETWEEN 0 AND 1000000000000);
