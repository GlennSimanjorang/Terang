ALTER TABLE "Invoice" ADD COLUMN "revision" INTEGER NOT NULL DEFAULT 0;
CREATE TABLE "InvoiceSubmission" (
    "key" TEXT PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "digest" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL
);
