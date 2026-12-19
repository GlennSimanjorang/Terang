-- Per-issuer default footer image box (PDF points) and optional per-invoice override.
ALTER TABLE "Issuer"
  ADD COLUMN "footerWidth" INTEGER NOT NULL DEFAULT 220,
  ADD COLUMN "footerHeight" INTEGER NOT NULL DEFAULT 34;

ALTER TABLE "Invoice"
  ADD COLUMN "footerWidth" INTEGER,
  ADD COLUMN "footerHeight" INTEGER;
