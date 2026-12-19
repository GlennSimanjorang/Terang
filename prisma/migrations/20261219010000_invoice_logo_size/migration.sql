-- Optional per-invoice logo box override (PDF points). NULL falls back to the issuer limit.
ALTER TABLE "Invoice"
  ADD COLUMN "logoWidth" INTEGER,
  ADD COLUMN "logoHeight" INTEGER;
