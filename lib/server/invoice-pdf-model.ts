// Pure invoice PDF model builder: no imports, only strip-able TypeScript syntax.

export const INVOICE_DEFAULT_ACCENT = "#C8FF2E";
export const INVOICE_DEFAULT_PAPER = "#F3F0E8";
export const INVOICE_DEFAULT_LOGO_WIDTH = 230;
export const INVOICE_DEFAULT_LOGO_HEIGHT = 44;
export const INVOICE_DEFAULT_FOOTER_WIDTH = 220;
export const INVOICE_DEFAULT_FOOTER_HEIGHT = 34;

export const TERANG_DEFAULT_ACCENT = "#0070C0";
export const TERANG_DEFAULT_PAPER = "#FFFFFF";

export type InvoicePdfTemplateKey = "terang" | "parataxis";

// Keep canonical identifiers intact. Older records may have a different
// prefix, a custom reference, or brackets already supplied by the issuer.
export function displayInvoiceNumber(template: InvoicePdfTemplateKey, number: string, prefix?: string): string {
  if (template !== "terang" || number.includes("[") || number.includes("]")) return number;
  const stem = prefix && number.startsWith(prefix) && /^\d+$/.test(number.slice(prefix.length))
    ? prefix
    : number.match(/^([A-Za-z0-9_-]*?\D)\d+$/)?.[1];
  return stem ? `${stem}[${number.slice(stem.length)}]` : number;
}

export type InvoicePdfSpecGroup = {
  category: string;
  rows: Array<{
    name: string;
    quantity: string;
    unit: string;
    freq: string;
    freqUnit: string;
  }>;
};

export type InvoicePdfModel = {
  templateKey: InvoicePdfTemplateKey;
  docCode: string;
  number: string;
  issueDate: string;
  issueDateLong: string;
  issueDateFooter: string;
  dueDate: string;
  itemCount: number;
  issuer: {
    name: string;
    ownerName: string | null;
    address: string | null;
    email: string | null;
    tagline: string | null;
    website: string | null;
    contactName: string | null;
    contactPhone: string | null;
    contactEmail: string | null;
    signatoryName: string | null;
    signatoryCity: string | null;
    accentColor: string;
    paperColor: string;
    logoWidth: number;
    logoHeight: number;
    footerWidth: number;
    footerHeight: number;
  };
  billTo: {
    name: string;
    contactName: string | null;
    address: string | null;
    phone: string | null;
  };
  project: {
    name: string;
    venue: string | null;
    date: string | null;
    detail: string | null;
  };
  sections: Array<{
    numberLabel: string;
    sectionAmount: string;
    title: string;
    rows: Array<{
      description: string;
      quantity: string;
      unit: string;
      freq: string;
      freqUnit: string;
      unitPrice: string;
      amount: string;
    }>;
  }>;
  specs: InvoicePdfSpecGroup[];
  pricingMode: "ITEM" | "PACKAGE" | "SECTION";
  subtotal: string;
  discount: string | null;
  vatLabel: string | null;
  tax: string | null;
  total: string;
  payment: {
    bankName: string;
    accountNumber: string;
    accountName: string;
    dueDate: string;
  };
  notes: string | null;
};

type SnapshotShape = {
  issuer?: {
    templateKey?: string;
    name?: string;
    ownerName?: string | null;
    address?: string | null;
    email?: string | null;
    tagline?: string | null;
    website?: string | null;
    contactName?: string | null;
    contactPhone?: string | null;
    contactEmail?: string | null;
    signatoryName?: string | null;
    signatoryCity?: string | null;
    docCode?: string;
    accentColor?: string;
    paperColor?: string;
    logoWidth?: number;
    logoHeight?: number;
    footerWidth?: number;
    footerHeight?: number;
  };
  billTo?: {
    name?: string;
    contactName?: string | null;
    address?: string | null;
    phone?: string | null;
  };
  payment?: {
    bankName?: string;
    accountNumber?: string;
    accountName?: string;
  };
};

export type PdfSource = {
  number: string | null;
  issueDate: Date | string;
  dueDate: Date | string | null;
  customerName?: string | null;
  customerPic?: string | null;
  customerAddress?: string | null;
  customerPhone?: string | null;
  projectName: string;
  projectVenue: string | null;
  projectEndDate?: Date | string | null;
  projectDate: Date | string | null;
  pricingMode?: "ITEM" | "PACKAGE" | "SECTION";
  subtotal: bigint | number;
  discountAmount: bigint | number;
  vatBps?: number | null;
  taxAmount: bigint | number;
  total: bigint | number;
  logoWidth: number | null;
  logoHeight: number | null;
  footerWidth: number | null;
  footerHeight: number | null;
  notes: string | null;
  issuedSnapshot: unknown;
  issuer: {
    templateKey?: string | null;
    numberPrefix?: string;
    name: string;
    ownerName?: string | null;
    address?: string | null;
    email?: string | null;
    tagline: string | null;
    website: string | null;
    contactName?: string | null;
    contactPhone: string | null;
    contactEmail?: string | null;
    signatoryName?: string | null;
    signatoryCity?: string | null;
    docCode: string;
    accentColor: string;
    paperColor: string;
    logoWidth?: number | null;
    logoHeight?: number | null;
    footerWidth?: number | null;
    footerHeight?: number | null;
  };
  customer?: {
    name: string;
    contactName?: string | null;
    address: string | null;
    phone?: string | null;
  } | null;
  bankAccount: {
    bankName: string;
    accountNumber: string;
    accountName: string;
  };
  sections: Array<{
    sectionPrice?: bigint | number | null;
    title: string;
    items: Array<{
      description: string;
      quantity: number | string | { toString(): string } | null;
      unit: string | null;
      freq?: number | string | { toString(): string } | null;
      freqUnit?: string | null;
      unitPrice: bigint | number;
      amount: bigint | number;
    }>;
  }>;
  specs?: Array<{
    category: string;
    name: string;
    quantity: number | string | { toString(): string } | null;
    unit: string | null;
    freq: number | string | { toString(): string } | null;
    freqUnit: string | null;
  }>;
};

const SHORT_MONTHS_ID = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const FULL_MONTHS_ID = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString().slice(0, 10) : value.slice(0, 10);
}

function toNum(value: bigint | number): number {
  const num = typeof value === "bigint" ? Number(value) : value;
  if (!Number.isSafeInteger(num)) throw new RangeError("Nilai uang melebihi batas.");
  return num;
}

function groupThousands(value: number): string {
  return Math.trunc(Math.abs(value)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

function rupiah(value: number): string {
  return `${value < 0 ? "-" : ""}Rp${groupThousands(value)}`;
}

function rupiahSpaced(value: number): string {
  return `${value < 0 ? "-" : ""}Rp ${groupThousands(value)}`;
}

function amount(value: number): string {
  return `${value < 0 ? "-" : ""}${groupThousands(value)}`;
}

function idr(value: number): string {
  return `${value < 0 ? "-" : ""}IDR${groupThousands(value)}`;
}

function formatDecimal(value: number | string | { toString(): string } | null | undefined): string {
  if (value === null || value === undefined) return "";
  const num = typeof value === "number" ? value : Number(value.toString());
  if (!Number.isFinite(num)) return "";
  if (Number.isInteger(num)) return String(num);
  return num.toFixed(2).replace(/0+$/, "").replace(/\.$/, "").replace(".", ",");
}

function dateShort(iso: string): string {
  const [year, month, day] = iso.split("-");
  return `${day}/${month}/${year}`;
}

export function eventDate(start: string, end?: string | null) {
  const months = "JAN FEB MAR APR MEI JUN JUL AGU SEP OKT NOV DES".split(" ");
  const [year, month, day] = start.split("-").map(Number);
  const single = `${day} ${months[month - 1]} ${year}`;
  if (!end) return single;
  const [lastYear, lastMonth, lastDay] = end.split("-").map(Number);
  const first = year !== lastYear ? single : month !== lastMonth ? `${day} ${months[month - 1]}` : String(day);
  return `${first} - ${lastDay} ${months[lastMonth - 1]} ${lastYear}`;
}

function dateLong(iso: string): string {
  const [year, month, day] = iso.split("-");
  const monthLabel = SHORT_MONTHS_ID[Number(month) - 1] ?? month;
  return `${Number(day)} ${monthLabel} ${year}`;
}

function dateFooter(iso: string): string {
  const [year, month, day] = iso.split("-");
  return `${Number(day)} ${FULL_MONTHS_ID[Number(month) - 1] ?? month} ${year}`;
}

function resolveTemplateKey(
  explicit: string | null | undefined,
  docCode: string,
  name: string,
): InvoicePdfTemplateKey {
  const norm = explicit?.trim().toLowerCase();
  if (norm === "terang") return "terang";
  if (norm === "parataxis") return "parataxis";
  if (docCode.trim().toUpperCase() === "TRG" || name.trim().toUpperCase().includes("TERANG")) return "terang";
  return "parataxis";
}

function groupSpecs(specs: PdfSource["specs"]): InvoicePdfSpecGroup[] {
  if (!specs?.length) return [];
  const groups: InvoicePdfSpecGroup[] = [];
  const indexByKey = new Map<string, number>();
  for (const spec of specs) {
    const category = spec.category.trim() || "Lainnya";
    const key = category.toLowerCase();
    let idx = indexByKey.get(key);
    if (idx === undefined) {
      idx = groups.length;
      indexByKey.set(key, idx);
      groups.push({ category, rows: [] });
    }
    groups[idx].rows.push({
      name: spec.name,
      quantity: formatDecimal(spec.quantity),
      unit: spec.unit?.trim() || "",
      freq: formatDecimal(spec.freq),
      freqUnit: spec.freqUnit?.trim() || "",
    });
  }
  return groups;
}

export function buildInvoicePdfModel(source: PdfSource): InvoicePdfModel {
  const snap = (source.issuedSnapshot && typeof source.issuedSnapshot === "object"
    ? source.issuedSnapshot
    : null) as SnapshotShape | null;

  const docCode = snap?.issuer?.docCode ?? source.issuer.docCode;
  const issuerName = snap?.issuer?.name ?? source.issuer.name;
  const templateKey = resolveTemplateKey(
    snap?.issuer?.templateKey ?? source.issuer.templateKey,
    docCode,
    issuerName,
  );
  const pricingMode = source.pricingMode ?? "ITEM";
  const isTerang = templateKey === "terang";

  const issuer = {
    name: issuerName,
    ownerName: snap?.issuer?.ownerName !== undefined ? snap.issuer.ownerName : (source.issuer.ownerName ?? null),
    address: snap?.issuer?.address !== undefined ? snap.issuer.address : (source.issuer.address ?? null),
    email: snap?.issuer?.email !== undefined ? snap.issuer.email : (source.issuer.email ?? null),
    tagline: snap?.issuer?.tagline !== undefined ? snap.issuer.tagline : source.issuer.tagline,
    website: snap?.issuer?.website !== undefined ? snap.issuer.website : source.issuer.website,
    contactName: snap?.issuer?.contactName !== undefined ? snap.issuer.contactName : (source.issuer.contactName ?? null),
    contactPhone: snap?.issuer?.contactPhone !== undefined ? snap.issuer.contactPhone : source.issuer.contactPhone,
    contactEmail: snap?.issuer?.contactEmail !== undefined ? snap.issuer.contactEmail : (source.issuer.contactEmail ?? null),
    signatoryName: snap?.issuer?.signatoryName !== undefined ? snap.issuer.signatoryName : (source.issuer.signatoryName ?? null),
    signatoryCity: snap?.issuer?.signatoryCity !== undefined ? snap.issuer.signatoryCity : (source.issuer.signatoryCity ?? null),
    accentColor: isTerang ? TERANG_DEFAULT_ACCENT : (snap?.issuer?.accentColor ?? source.issuer.accentColor ?? INVOICE_DEFAULT_ACCENT),
    paperColor: isTerang ? TERANG_DEFAULT_PAPER : (snap?.issuer?.paperColor ?? source.issuer.paperColor ?? INVOICE_DEFAULT_PAPER),
    logoWidth: source.logoWidth ?? snap?.issuer?.logoWidth ?? source.issuer.logoWidth ?? INVOICE_DEFAULT_LOGO_WIDTH,
    logoHeight: source.logoHeight ?? snap?.issuer?.logoHeight ?? source.issuer.logoHeight ?? INVOICE_DEFAULT_LOGO_HEIGHT,
    footerWidth: source.footerWidth ?? snap?.issuer?.footerWidth ?? source.issuer.footerWidth ?? INVOICE_DEFAULT_FOOTER_WIDTH,
    footerHeight: source.footerHeight ?? snap?.issuer?.footerHeight ?? source.issuer.footerHeight ?? INVOICE_DEFAULT_FOOTER_HEIGHT,
  };

  const billTo = {
    name: source.customerName?.trim() || snap?.billTo?.name || source.customer?.name || "",
    contactName: source.customerPic !== undefined && source.customerPic !== null
      ? source.customerPic
      : (snap?.billTo?.contactName !== undefined ? snap.billTo.contactName : (source.customer?.contactName ?? null)),
    address: source.customerAddress !== undefined && source.customerAddress !== null
      ? source.customerAddress
      : (snap?.billTo?.address !== undefined ? snap.billTo.address : (source.customer?.address ?? null)),
    phone: source.customerPhone !== undefined && source.customerPhone !== null
      ? source.customerPhone
      : (snap?.billTo?.phone !== undefined ? snap.billTo.phone : (source.customer?.phone ?? null)),
  };

  const paymentBank = {
    bankName: snap?.payment?.bankName ?? source.bankAccount.bankName,
    accountNumber: snap?.payment?.accountNumber ?? source.bankAccount.accountNumber,
    accountName: snap?.payment?.accountName ?? source.bankAccount.accountName,
  };

  const issueIso = toIso(source.issueDate);
  const dueIso = source.dueDate ? toIso(source.dueDate) : null;
  const projectDateLabel = source.projectDate ? eventDate(toIso(source.projectDate), source.projectEndDate ? toIso(source.projectEndDate) : null) : null;
  const projectVenue = source.projectVenue?.trim() || null;
  const projectDetailParts = [projectVenue, projectDateLabel].filter(Boolean);
  const projectDetail = projectDetailParts.length ? projectDetailParts.join(isTerang ? " " : " / ") : null;

  const discountVal = toNum(source.discountAmount);
  const itemCount = source.sections.reduce((sum, sec) => sum + sec.items.length, 0);

  return {
    templateKey,
    docCode,
    number: displayInvoiceNumber(templateKey, source.number?.trim() || "DRAFT", source.issuer.numberPrefix),
    issueDate: dateShort(issueIso),
    issueDateLong: dateLong(issueIso),
    issueDateFooter: dateFooter(issueIso),
    dueDate: dueIso ? dateShort(dueIso) : "",
    itemCount,
    issuer,
    billTo,
    project: {
      name: source.projectName,
      venue: projectVenue,
      date: projectDateLabel,
      detail: projectDetail,
    },
    sections: source.sections.map((section, index) => ({
      sectionAmount: pricingMode === "SECTION" ? rupiahSpaced(toNum(section.sectionPrice ?? 0)) : "",
      numberLabel: String(index + 1).padStart(2, "0"),
      title: section.title,
      rows: section.items.map((item) => ({
        description: item.description,
        quantity: formatDecimal(item.quantity),
        unit: item.unit?.trim() || "",
        freq: formatDecimal(item.freq),
        freqUnit: item.freqUnit?.trim() || "",
        unitPrice: isTerang ? amount(toNum(item.unitPrice)) : pricingMode === "ITEM" ? rupiahSpaced(toNum(item.unitPrice)) : "",
        amount: isTerang ? amount(toNum(item.amount)) : pricingMode === "ITEM" ? rupiahSpaced(toNum(item.amount)) : "",
      })),
    })),
    specs: groupSpecs(source.specs),
    pricingMode,
    subtotal: rupiah(toNum(source.subtotal)),
    discount: !isTerang && discountVal > 0 ? rupiah(discountVal) : null,
    // PPN feature is removed; never render a PPN/TAX row in preview or PDF.
    // Legacy invoices retain their stored `total` untouched.
    vatLabel: !isTerang && source.vatBps != null ? `VAT ${(source.vatBps / 100).toString().replace(".", ",")}%` : null,
    tax: !isTerang && source.vatBps != null ? rupiah(toNum(source.taxAmount)) : null,
    total: isTerang ? amount(toNum(source.total)) : idr(toNum(source.total)),
    payment: {
      bankName: paymentBank.bankName,
      accountNumber: paymentBank.accountNumber,
      accountName: paymentBank.accountName,
      dueDate: dueIso ? dateShort(dueIso) : "",
    },
    notes: source.notes?.trim() || null,
  };
}
