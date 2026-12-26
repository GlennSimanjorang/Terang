// Pure invoice helpers: no imports, only strip-able TypeScript syntax, so that
// `node --experimental-strip-types` can run them directly in unit tests.

export const MAX_MONEY = 1_000_000_000_000;
export const MAX_QUANTITY = 100_000;

export type InvoiceStatus = "draft" | "issued" | "paid" | "void";

function requireInteger(value: number, label: string) {
  if (typeof value !== "number" || !Number.isSafeInteger(value)) {
    throw new RangeError(`${label} harus bilangan bulat.`);
  }
}

export type InvoiceNumberStyle = "year" | "compact";

// Quantities and frequencies use up to two decimals (0.5 day, 1.25 unit) and
// are scaled to hundredths before multiplying money so the result stays whole rupiah.
function decimalInHundredths(value: number, label: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new RangeError(`${label} harus berupa angka.`);
  }
  const scaled = Math.round(value * 100);
  if (Math.abs(value * 100 - scaled) > 1e-6) {
    throw new RangeError(`${label} maksimal 2 angka desimal.`);
  }
  if (scaled < 1 || value > MAX_QUANTITY) {
    throw new RangeError(`${label} harus 0,01 sampai ${MAX_QUANTITY}.`);
  }
  return scaled;
}

export function isValidQuantity(quantity: number | null): boolean {
  if (quantity === null) return true;
  try {
    decimalInHundredths(quantity, "quantity");
    return true;
  } catch {
    return false;
  }
}

export function isValidFreq(freq: number | null): boolean {
  if (freq === null) return true;
  try {
    decimalInHundredths(freq, "freq");
    return true;
  } catch {
    return false;
  }
}

export function lineAmount(quantity: number | null, unitPrice: number, freq: number | null = 1): number {
  requireInteger(unitPrice, "unitPrice");
  if (unitPrice < 0 || unitPrice > MAX_MONEY) throw new RangeError(`unitPrice harus 0 sampai ${MAX_MONEY}.`);
  const qtyScaled = quantity === null ? BigInt(100) : BigInt(decimalInHundredths(quantity, "quantity"));
  const freqScaled = freq === null ? BigInt(100) : BigInt(decimalInHundredths(freq, "freq"));
  const product = qtyScaled * freqScaled * BigInt(unitPrice);
  // Half-up rounding from ten-thousandths (100 * 100) to whole rupiah.
  const rounded = (product + BigInt(5000)) / BigInt(10000);
  if (rounded > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError("Jumlah baris melebihi batas.");
  }
  return Number(rounded);
}

export function invoiceTotals(
  amounts: number[],
  discountAmount = 0,
  taxAmount = 0,
): { subtotal: number; total: number } {
  requireInteger(discountAmount, "discountAmount");
  requireInteger(taxAmount, "taxAmount");
  if (discountAmount < 0 || discountAmount > MAX_MONEY) throw new RangeError(`discountAmount harus 0 sampai ${MAX_MONEY}.`);
  if (taxAmount < 0 || taxAmount > MAX_MONEY) throw new RangeError(`taxAmount harus 0 sampai ${MAX_MONEY}.`);
  let subtotal = 0;
  for (const amount of amounts) {
    requireInteger(amount, "amount");
    if (amount < 0) throw new RangeError("amount tidak boleh negatif.");
    subtotal += amount;
    if (!Number.isSafeInteger(subtotal)) throw new RangeError("Subtotal melebihi batas.");
  }
  const total = subtotal - discountAmount + taxAmount;
  if (!Number.isSafeInteger(total)) throw new RangeError("Total melebihi batas.");
  if (total < 0) throw new RangeError("Total tidak boleh negatif.");
  return { subtotal, total };
}

export function formatInvoiceNumber(
  prefix: string,
  year: number,
  sequence: number,
  style: InvoiceNumberStyle = "year",
): string {
  requireInteger(sequence, "sequence");
  if (sequence < 1) throw new RangeError("sequence harus minimal 1.");
  if (style === "compact") {
    return `${prefix}${sequence}`;
  }
  requireInteger(year, "year");
  return `${prefix}/${year}/${String(sequence).padStart(4, "0")}`;
}

export function sequenceFromNumber(
  number: string,
  prefix: string,
  year: number,
  style: InvoiceNumberStyle = "year",
): number | null {
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
  if (style === "compact") {
    const match = new RegExp(`^${escaped}(\\d+)$`).exec(number);
    if (!match) return null;
    const sequence = Number(match[1]);
    return Number.isSafeInteger(sequence) && sequence >= 1 ? sequence : null;
  }
  const match = new RegExp(`^${escaped}/${year}/(\\d{4,})$`).exec(number);
  if (!match) return null;
  const sequence = Number(match[1]);
  return Number.isSafeInteger(sequence) && sequence >= 1 ? sequence : null;
}

function parseIso(iso: string): { year: number; month: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) throw new RangeError(`Tanggal harus YYYY-MM-DD: ${iso}`);
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
    throw new RangeError(`Tanggal tidak valid: ${iso}`);
  }
  return { year, month, day };
}

export function isoToDate(iso: string): Date {
  const { year, month, day } = parseIso(iso);
  return new Date(Date.UTC(year, month - 1, day));
}

export function dateToIso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(isoDate: string, days: number): string {
  requireInteger(days, "days");
  const { year, month, day } = parseIso(isoDate);
  return dateToIso(new Date(Date.UTC(year, month - 1, day + days)));
}

export function todayIso(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const pick = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${pick("year")}-${pick("month")}-${pick("day")}`;
}

export function isOverdue(status: InvoiceStatus, dueDate: string, today: string): boolean {
  return status === "issued" && dueDate < today;
}

export function moneyToNumber(value: bigint): number {
  if (value > BigInt(Number.MAX_SAFE_INTEGER) || value < BigInt(Number.MIN_SAFE_INTEGER)) {
    throw new RangeError("Nilai uang melebihi batas bilangan aman.");
  }
  return Number(value);
}


export function hasLegacyBilling(invoice: {
  discountAmount: number | bigint;
  vatBps?: number | null;
  taxAmount?: number | bigint;
  sections: { items: { freq: unknown }[] }[];
}) {
  return Boolean(invoice.discountAmount || (invoice.vatBps == null && invoice.taxAmount) ||
    invoice.sections.some(section => section.items.some(item => item.freq != null && Number(item.freq) !== 1)));
}

export function grossUp(amounts: number[], vatBps: number | null) {
  const { subtotal } = invoiceTotals(amounts);
  if (vatBps === null) return { subtotal, taxAmount: 0, total: subtotal };
  if (!Number.isInteger(vatBps) || vatBps < 0 || vatBps >= 10000) {
    throw new RangeError("VAT harus 0 hingga kurang dari 100%.");
  }
  const divisor = BigInt(10000 - vatBps);
  const total = Number((BigInt(subtotal) * BigInt(10000) + divisor / BigInt(2)) / divisor);
  const taxAmount = total - subtotal;
  if (!Number.isSafeInteger(total) || taxAmount > MAX_MONEY) throw new RangeError("VAT melebihi batas.");
  return { subtotal, taxAmount, total };
}
