// Pure invoice formatting helpers: no imports, only strip-able TypeScript syntax.

const shortMonths = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

export function formatRupiah(value: number): string {
  if (typeof value !== "number" || !Number.isSafeInteger(value)) {
    throw new RangeError("Nilai rupiah harus bilangan bulat.");
  }
  const sign = value < 0 ? "-" : "";
  const digits = String(Math.abs(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${sign}Rp${digits}`;
}

function splitIso(iso: string): { year: string; month: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) throw new RangeError(`Tanggal harus YYYY-MM-DD: ${iso}`);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) throw new RangeError(`Tanggal tidak valid: ${iso}`);
  return { year: match[1], month, day };
}

export function formatDateId(iso: string): string {
  const { year, month, day } = splitIso(iso);
  return `${String(day).padStart(2, "0")}/${String(month).padStart(2, "0")}/${year}`;
}

export function formatDateIdLong(iso: string): string {
  const { year, month, day } = splitIso(iso);
  return `${day} ${shortMonths[month - 1]} ${year}`;
}
