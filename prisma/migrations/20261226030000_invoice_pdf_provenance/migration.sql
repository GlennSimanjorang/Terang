ALTER TABLE "Invoice"
  ADD COLUMN "pdfReconstructed" BOOLEAN NOT NULL DEFAULT FALSE,
  ADD CONSTRAINT "Invoice_reconstructed_requires_pdf"
    CHECK (NOT "pdfReconstructed" OR "pdfKey" IS NOT NULL);
