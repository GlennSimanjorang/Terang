import assert from "node:assert/strict";
import test from "node:test";
import { buildInvoicePdfModel } from "../lib/server/invoice-pdf-model.ts";

function fixtureSource({
  number = "INV/2026/0003",
  snapshot = null,
  live = {},
} = {}) {
  return {
    number,
    issueDate: new Date("2026-12-11T00:00:00Z"),
    dueDate: new Date("2026-12-17T00:00:00Z"),
    projectName: "Fixture Launch",
    projectVenue: "Fixture Hall",
    projectDate: new Date("2026-12-02T00:00:00Z"),
    subtotal: 17250000n,
    discountAmount: 0n,
    taxAmount: 0n,
    total: 17250000n,
    logoWidth: null,
    logoHeight: null,
    footerWidth: live.footerWidth ?? null,
    footerHeight: live.footerHeight ?? null,
    notes: null,
    issuedSnapshot: snapshot,
    issuer: {
      name: live.issuerName ?? "Fixture Issuer A",
      tagline: "Live Event Production",
      website: "example.invalid",
      contactPhone: "+62 800-0000-0000",
      docCode: "FXA",
      accentColor: "#C8FF2E",
      paperColor: "#F3F0E8",
    },
    customer: {
      name: live.customerName ?? "Fixture Customer",
      address: "Jl. Fixture No. 1",
    },
    bankAccount: {
      bankName: "Fixture Bank",
      accountNumber: "0000000001",
      accountName: "Fixture Holder",
    },
    sections: [
      {
        title: "EQUIPMENT",
        items: [
          { description: "LED 3 x 5", quantity: null, unit: null, unitPrice: 6000000n, amount: 6000000n },
          { description: "Base LED T 2m", quantity: null, unit: null, unitPrice: 1500000n, amount: 1500000n },
          { description: "TV LED", quantity: 2, unit: "Unit", unitPrice: 375000n, amount: 750000n },
          { description: "Genset 40 kVA", quantity: 1, unit: "Set", unitPrice: 4500000n, amount: 4500000n },
          { description: "Sound system 4000 W", quantity: 1, unit: "Set", unitPrice: 4500000n, amount: 4500000n },
        ],
      },
    ],
  };
}

test("model for the INV/2026/0003 fixture", () => {
  const m = buildInvoicePdfModel(fixtureSource({ number: "INV/2026/0003", snapshot: null }));
  assert.equal(m.number, "INV/2026/0003");
  assert.equal(m.issueDate, "11/12/2026");
  assert.equal(m.payment.dueDate, "17/12/2026");
  assert.equal(m.sections[0].numberLabel, "01");
  assert.equal(m.project.detail, "Fixture Hall 2 Des 2026");
  assert.equal(m.sections[0].rows[0].quantity, "");
  assert.equal(m.sections[0].rows[2].unitPrice, "Rp 375.000");
  assert.equal(m.sections[0].rows[2].amount, "Rp 750.000");
  assert.equal(m.subtotal, "Rp17.250.000");
  assert.equal(m.total, "IDR17.250.000");
  assert.equal(m.discount, null);
  assert.equal(m.tax, null);
});

test("draft is labelled DRAFT", () => {
  assert.equal(buildInvoicePdfModel(fixtureSource({ number: null })).number, "DRAFT");
});

test("fractional quantities use an Indonesian decimal comma", () => {
  const source = fixtureSource();
  source.sections[0].items[2].quantity = 1.5;
  source.sections[0].items[3].quantity = 0.25;
  const m = buildInvoicePdfModel(source);
  assert.equal(m.sections[0].rows[2].quantity, "1,5");
  assert.equal(m.sections[0].rows[3].quantity, "0,25");
});

test("RF5 snapshot wins over live master data", () => {
  const m = buildInvoicePdfModel(
    fixtureSource({
      number: "X",
      live: { customerName: "Renamed" },
      snapshot: { billTo: { name: "Frozen" } },
    }),
  );
  assert.equal(m.billTo.name, "Frozen");
});

test("footer size uses per-invoice override and issued snapshot", () => {
  assert.equal(buildInvoicePdfModel(fixtureSource()).issuer.footerWidth, 220);
  assert.equal(buildInvoicePdfModel(fixtureSource()).issuer.footerHeight, 34);
  const overridden = buildInvoicePdfModel(fixtureSource({ live: { footerWidth: 300, footerHeight: 60 } }));
  assert.equal(overridden.issuer.footerWidth, 300);
  assert.equal(overridden.issuer.footerHeight, 60);
  const snapped = buildInvoicePdfModel(
    fixtureSource({
      snapshot: { issuer: { footerWidth: 260, footerHeight: 48 } },
    }),
  );
  assert.equal(snapped.issuer.footerWidth, 260);
  assert.equal(snapped.issuer.footerHeight, 48);
});
