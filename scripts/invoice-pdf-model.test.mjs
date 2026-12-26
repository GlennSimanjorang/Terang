import assert from "node:assert/strict";
import test from "node:test";
import { eventDate, buildInvoicePdfModel, displayInvoiceNumber } from "../lib/server/invoice-pdf-model.ts";

test("TERANG brackets only the sequence and keeps canonical and legacy references intact", () => {
  for (const [number, prefix, expected] of [
    ["Inv3", "Inv", "Inv[3]"],
    ["TRG-003", "TRG-", "TRG-[003]"],
    ["A123", "A1", "A1[23]"],
    ["Inv112", "NEW", "Inv[112]"],
    ["Inv[3]", "Inv", "Inv[3]"],
    ["INV/2025/0001", "Inv", "INV/2025/0001"],
    ["CUSTOM", "Inv", "CUSTOM"],
  ]) {
    const source = fixtureSource({ templateKey: "terang", number });
    source.issuer.numberPrefix = prefix;
    assert.equal(buildInvoicePdfModel(source).number, expected);
    assert.equal(displayInvoiceNumber("terang", expected, prefix), expected);
    assert.equal(displayInvoiceNumber("parataxis", number, prefix), number);
    assert.equal(source.number, number);
  }
});

function fixtureSource({
  number = "INV/2026/0003",
  snapshot = null,
  live = {},
  templateKey = "parataxis",
  taxAmount = 0n,
  specs = [],
  dueDate = new Date("2026-12-17T00:00:00Z"),
} = {}) {
  return {
    number,
    issueDate: new Date("2026-12-11T00:00:00Z"),
    dueDate,
    customerName: live.customerName ?? null,
    projectName: "Fixture Launch",
    projectVenue: "Fixture Hall",
    projectDate: new Date("2026-12-02T00:00:00Z"),
    subtotal: 17250000n,
    discountAmount: 0n,
    taxAmount,
    total: 17250000n,
    logoWidth: null,
    logoHeight: null,
    footerWidth: live.footerWidth ?? null,
    footerHeight: live.footerHeight ?? null,
    notes: null,
    issuedSnapshot: snapshot,
    issuer: {
      templateKey,
      name: live.issuerName ?? "Fixture Issuer A",
      tagline: "Live Event Production",
      website: "example.invalid",
      contactPhone: "+62 800-0000-0000",
      docCode: templateKey === "terang" ? "TRG" : "FXA",
      accentColor: templateKey === "terang" ? "#0070C0" : "#C8FF2E",
      paperColor: templateKey === "terang" ? "#FFFFFF" : "#F3F0E8",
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
          { description: "LED 3 x 5", quantity: null, unit: null, freq: null, freqUnit: null, unitPrice: 6000000n, amount: 6000000n },
          { description: "Base LED T 2m", quantity: null, unit: null, freq: null, freqUnit: null, unitPrice: 1500000n, amount: 1500000n },
          { description: "TV LED", quantity: 2, unit: "Unit", freq: 3, freqUnit: "Day", unitPrice: 375000n, amount: 2250000n },
          { description: "Genset 40 kVA", quantity: 1, unit: "Set", freq: 1, freqUnit: "Day", unitPrice: 4500000n, amount: 4500000n },
          { description: "Sound system 4000 W", quantity: 1, unit: "Set", freq: 1, freqUnit: "Day", unitPrice: 4500000n, amount: 4500000n },
        ],
      },
    ],
    specs,
  };
}

test("model for the INV/2026/0003 PARATAXIS fixture", () => {
  const m = buildInvoicePdfModel(fixtureSource({ number: "INV/2026/0003", snapshot: null }));
  assert.equal(m.templateKey, "parataxis");
  assert.equal(m.number, "INV/2026/0003");
  assert.equal(m.issueDate, "11/12/2026");
  assert.equal(m.issueDateFooter, "11 Desember 2026");
  assert.equal(m.payment.dueDate, "17/12/2026");
  assert.equal(m.itemCount, 5);
  assert.equal(m.sections[0].numberLabel, "01");
  assert.equal(m.project.detail, "Fixture Hall / 2 DES 2026");
  const source = fixtureSource();
  source.projectVenue = "MENARA ASTRA";
  source.projectDate = new Date("2026-11-30T00:00:00Z");
  source.projectEndDate = new Date("2026-12-02T00:00:00Z");
  assert.equal(buildInvoicePdfModel(source).project.detail, "MENARA ASTRA / 30 NOV - 2 DES 2026");
  assert.equal(buildInvoicePdfModel({ ...source, projectVenue: null }).project.detail, "30 NOV - 2 DES 2026");
  assert.equal(buildInvoicePdfModel({ ...source, projectDate: null }).project.detail, "MENARA ASTRA");
  assert.equal(m.sections[0].rows[0].quantity, "");
  assert.equal(m.sections[0].rows[2].freq, "3");
  assert.equal(m.sections[0].rows[2].freqUnit, "Day");
  assert.equal(m.sections[0].rows[2].unitPrice, "Rp 375.000");
  assert.equal(m.subtotal, "Rp17.250.000");
  assert.equal(m.total, "IDR17.250.000");
  assert.equal(m.discount, null);
  assert.equal(m.tax, null);
});

test("PPN tax row is never emitted even on legacy invoices with stored taxAmount", () => {
  const m = buildInvoicePdfModel(fixtureSource({ taxAmount: 1900000n }));
  assert.equal(m.tax, null);
  assert.equal(m.total, "IDR17.250.000");
});

test("TERANG template uses fixed blue/white palette and groups specs by category", () => {
  const m = buildInvoicePdfModel(
    fixtureSource({
      templateKey: "terang",
      number: "Inv112",
      specs: [
        { category: "Lighting", name: "Beam 280", quantity: 8, unit: "Unit", freq: 1, freqUnit: "Day" },
        { category: "lighting", name: "Par LED", quantity: 12, unit: "Unit", freq: 1, freqUnit: "Day" },
        { category: "Rigging", name: "Truss 30x30", quantity: 20, unit: "m", freq: 1, freqUnit: "Day" },
      ],
    }),
  );
  assert.equal(m.templateKey, "terang");
  assert.equal(m.number, "Inv[112]");
  assert.equal(m.issuer.accentColor, "#0070C0");
  assert.equal(m.issuer.paperColor, "#FFFFFF");
  assert.equal(m.total, "17.250.000");
  assert.equal(m.sections[0].rows[0].unitPrice, "6.000.000");
  assert.equal(m.sections[0].rows[0].amount, "6.000.000");
  assert.equal(m.discount, null);
  assert.equal(m.tax, null);
  assert.equal(m.specs.length, 2);
  assert.equal(m.specs[0].category, "Lighting");
  assert.equal(m.specs[0].rows.length, 2);
  assert.equal(m.specs[1].category, "Rigging");
});

test("TERANG leaves a blank due date blank in the invoice model", () => {
  const m = buildInvoicePdfModel(fixtureSource({ templateKey: "terang", dueDate: null }));
  assert.equal(m.dueDate, "");
  assert.equal(m.payment.dueDate, "");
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
  const src = fixtureSource({
    number: "X",
    live: { customerName: "Renamed" },
    snapshot: { billTo: { name: "Frozen" } },
  });
  // Legacy invoices have customerName = null and reference the live Customer row.
  src.customerName = null;
  const m = buildInvoicePdfModel(src);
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

test("PARATAXIS shared prices stay outside descriptive rows", () => {
  const source = fixtureSource({ templateKey: "parataxis" });
  source.sections[0].sectionPrice = 12345;
  for (const pricingMode of ["PACKAGE", "SECTION"]) {
    const model = buildInvoicePdfModel({ ...source, pricingMode });
    assert.equal(model.pricingMode, pricingMode);
    assert.equal(model.sections[0].sectionAmount, pricingMode === "SECTION" ? "Rp 12.345" : "");
    for (const row of model.sections[0].rows) {
      assert.equal(row.unitPrice, "");
      assert.equal(row.amount, "");
    }
  }
});

test("DEC-07 date-only labels compress repeated months and years", () => {
  assert.equal(eventDate("2026-07-26"), "26 JUL 2026");
  assert.equal(eventDate("2026-07-26", "2026-07-28"), "26 - 28 JUL 2026");
  assert.equal(eventDate("2026-11-30", "2026-12-02"), "30 NOV - 2 DES 2026");
  assert.equal(eventDate("2026-12-30", "2027-01-02"), "30 DES 2026 - 2 JAN 2027");
});

test("VAT uses an Indonesian decimal comma only in the presentation label", () => {
  const source = fixtureSource({ templateKey: "parataxis" });
  assert.equal(buildInvoicePdfModel({ ...source, vatBps: 250 }).vatLabel, "VAT 2,5%");
  assert.equal(buildInvoicePdfModel({ ...source, vatBps: 125 }).vatLabel, "VAT 1,25%");
  assert.equal(buildInvoicePdfModel({ ...source, vatBps: null }).vatLabel, null);
});
