ALTER TABLE "Invoice" ADD COLUMN "pdfKey" TEXT;
CREATE UNIQUE INDEX "Invoice_pdfKey_key" ON "Invoice"("pdfKey");
