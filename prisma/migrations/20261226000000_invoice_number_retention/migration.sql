-- Live numbers remain protected by Invoice(issuerId, number). Retain only
-- the key on hard delete, including legacy custom numbers and other callers.
BEGIN;
CREATE TABLE "RetiredInvoiceNumber" (
  "issuerId" TEXT NOT NULL,
  "number" TEXT NOT NULL,
  PRIMARY KEY ("issuerId", "number")
);

CREATE FUNCTION retain_invoice_number() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD."number" IS NOT NULL THEN
    INSERT INTO "RetiredInvoiceNumber" ("issuerId", "number")
    VALUES (OLD."issuerId", OLD."number") ON CONFLICT DO NOTHING;
  END IF;
  RETURN OLD;
END;
$$;

CREATE TRIGGER invoice_number_retention BEFORE DELETE ON "Invoice"
FOR EACH ROW EXECUTE FUNCTION retain_invoice_number();
COMMIT;
