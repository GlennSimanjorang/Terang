import assert from "node:assert/strict";
import { test } from "node:test";
import {
  MAX_MONEY,
  addDays,
  dateToIso,
  formatInvoiceNumber,
  invoiceTotals,
  isOverdue,
  isValidFreq,
  isoToDate,
  lineAmount,
  moneyToNumber,
  sequenceFromNumber,
  todayIso,
} from "../lib/server/invoice-math.ts";
import { formatDateId, formatDateIdLong, formatRupiah } from "../lib/server/invoice-format.ts";

test("fixture INV/2026/0003 totals", () => {
  assert.equal(lineAmount(2, 375000), 750000);
  assert.equal(lineAmount(null, 6000000), 6000000);
  assert.deepEqual(invoiceTotals([6000000, 1500000, 750000, 4500000, 4500000], 0, 0), { subtotal: 17250000, total: 17250000 });
});

test("lineAmount supports Qty x Freq x Unit Price", () => {
  assert.equal(lineAmount(2, 500000, 3), 3000000);
  assert.equal(lineAmount(1.5, 100000, 2), 300000);
  assert.equal(lineAmount(2, 100001, 1.5), 300003);
  assert.equal(lineAmount(1, 1000, 0.5), 500);
  assert.equal(lineAmount(null, 250000, null), 250000);
  assert.equal(isValidFreq(2.5), true);
  assert.equal(isValidFreq(0), false);
  assert.equal(isValidFreq(1.005), false);
  assert.throws(() => lineAmount(1, 1000, 0), RangeError);
});

test("RF3 rejects negative total, decimal money and overflow", () => {
  assert.throws(() => invoiceTotals([1000], 2000, 0), RangeError);
  assert.throws(() => lineAmount(1, 1000.5), RangeError);
  assert.throws(() => lineAmount(0, 1000), RangeError);
  assert.throws(() => lineAmount(1, MAX_MONEY + 1), RangeError);
  assert.throws(() => lineAmount(100001, 1), RangeError);
});

test("fractional quantities stay whole rupiah", () => {
  assert.equal(lineAmount(0.5, 6000000), 3000000);
  assert.equal(lineAmount(1.5, 1000), 1500);
  assert.equal(lineAmount(0.01, 1000), 10);
  assert.equal(lineAmount(0.5, 375001), 187501);
  assert.throws(() => lineAmount(0.004, 1000), RangeError);
  assert.throws(() => lineAmount(1.005, 1000), RangeError);
});

test("totals apply discount and default tax to zero", () => {
  assert.deepEqual(invoiceTotals([10000, 5000], 1000), { subtotal: 15000, total: 14000 });
  assert.deepEqual(invoiceTotals([1000], 1000, 0), { subtotal: 1000, total: 0 });
  assert.deepEqual(invoiceTotals([10000, 5000]), { subtotal: 15000, total: 15000 });
});

test("numbering supports PARATAXIS year style and TERANG compact style", () => {
  assert.equal(formatInvoiceNumber("INV", 2026, 3), "INV/2026/0003");
  assert.equal(formatInvoiceNumber("INV", 2026, 12345), "INV/2026/12345");
  assert.equal(formatInvoiceNumber("Inv", 0, 112, "compact"), "Inv112");
  assert.equal(sequenceFromNumber("INV/2026/0010", "INV", 2026), 10);
  assert.equal(sequenceFromNumber("INV/2025/0010", "INV", 2026), null);
  assert.equal(sequenceFromNumber("Inv112", "Inv", 0, "compact"), 112);
  assert.equal(sequenceFromNumber("Inv[112]", "Inv", 0, "compact"), null);
  assert.equal(sequenceFromNumber("custom-7", "INV", 2026), null);
});

test("RF2 dates ignore the machine timezone", () => {
  assert.equal(addDays("2026-12-11", 6), "2026-12-17");
  assert.equal(addDays("2026-12-28", 5), "2027-01-02");
  assert.equal(addDays("2026-02-27", 2), "2026-03-01");
  assert.equal(todayIso(new Date("2026-12-14T18:00:00Z")), "2026-12-15");
  assert.equal(todayIso(new Date("2026-12-14T16:59:00Z")), "2026-12-14");
  assert.equal(dateToIso(isoToDate("2026-12-11")), "2026-12-11");
  assert.throws(() => isoToDate("2026-02-30"), RangeError);
});

test("overdue helper preserved for legacy callers", () => {
  assert.equal(isOverdue("issued", "2026-12-17", "2026-12-18"), true);
  assert.equal(isOverdue("issued", "2026-12-17", "2026-12-17"), false);
  assert.equal(isOverdue("paid", "2026-12-17", "2026-12-18"), false);
});

test("money from bigint", () => {
  assert.equal(moneyToNumber(17250000n), 17250000);
  assert.throws(() => moneyToNumber(BigInt(Number.MAX_SAFE_INTEGER) + 1n), RangeError);
});

test("formatting", () => {
  assert.equal(formatRupiah(17250000), "Rp17.250.000");
  assert.equal(formatRupiah(0), "Rp0");
  assert.equal(formatDateId("2026-12-11"), "11/12/2026");
  assert.equal(formatDateIdLong("2026-12-02"), "2 Des 2026");
  assert.equal(formatDateIdLong("2026-05-09"), "9 Mei 2026");
});

test("gross-up rounds once and rejects invalid rates and overflow", async () => {
  const { grossUp, MAX_MONEY } = await import("../lib/server/invoice-math.ts");
  assert.deepEqual(grossUp([30000000], 250), { subtotal: 30000000, taxAmount: 769231, total: 30769231 });
  assert.equal(grossUp([123], null).total, 123);
  assert.equal(grossUp([1], 6000).total, 3);
  for (const rate of [-1, 1.5, NaN, Infinity, 10000]) assert.throws(() => grossUp([1], rate));
  assert.throws(() => grossUp([MAX_MONEY], 9999));
});
