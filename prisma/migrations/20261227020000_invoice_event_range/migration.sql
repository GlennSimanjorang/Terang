ALTER TABLE "Invoice" ADD COLUMN "projectEndDate" DATE CHECK ("projectEndDate" IS NULL OR ("projectDate" IS NOT NULL AND "projectEndDate" >= "projectDate"));
