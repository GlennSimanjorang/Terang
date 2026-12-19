-- Per-issuer maximum logo box on white invoices (PDF points; preview uses 1pt = 1px).
ALTER TABLE "Issuer"
  ADD COLUMN "logoWidth" INTEGER NOT NULL DEFAULT 230,
  ADD COLUMN "logoHeight" INTEGER NOT NULL DEFAULT 44;
