// Pure invoice PDF model builder: no imports, only strip-able TypeScript syntax.

export const INVOICE_DEFAULT_ACCENT = "#C8FF2E";
export const INVOICE_DEFAULT_PAPER = "#F3F0E8";
export const INVOICE_DEFAULT_LOGO_WIDTH = 230;
export const INVOICE_DEFAULT_LOGO_HEIGHT = 44;
export const INVOICE_DEFAULT_FOOTER_WIDTH = 220;
export const INVOICE_DEFAULT_FOOTER_HEIGHT = 34;

export type InvoicePdfModel = {
  docCode: string;
  number: string;
  issueDate: string;
  dueDate: string;
  issuer: {
    name: string;
    tagline: string | null;
    website: string | null;
    contactPhone: string | null;
    accentColor: string;
    paperColor: string;
    logoWidth: number;
    logoHeight: number;
    footerWidth: number;
    footerHeight: number;
  };
  billTo: {
    name: string;
    address: string | null;
  };
  project: {
    name: string;
    detail: string | null;
  };
  sections: Array<{
    numberLabel: string;
    title: string;
    rows: Array<{
      description: string;
      quantity: string;
      unit: string;
      unitPrice: string;
      amount: string;
    }>;
  }>;
  subtotal: string;
  discount: string | null;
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
    name?: string;
    tagline?: string | null;
    website?: string | null;
    contactPhone?: string | null;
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
    address?: string | null;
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
  dueDate: Date | string;
  projectName: string;
  projectVenue: string | null;
  projectDate: Date | string | null;
  subtotal: bigint | number;
  discountAmount: bigint | number;
  taxAmount: bigint | number;
  total: bigint | number;
  logoWidth: number | null;
  logoHeight: number | null;
  footerWidth: number | null;
  footerHeight: number | null;
  notes: string | null;
  issuedSnapshot: unknown;
  issuer: {
    name: string;
    tagline: string | null;
    website: string | null;
    contactPhone: string | null;
    docCode: string;
    accentColor: string;
    paperColor: string;
    logoWidth?: number | null;
    logoHeight?: number | null;
    footerWidth?: number | null;
    footerHeight?: number | null;
  };
  customer: {
    name: string;
    address: string | null;
  };
  bankAccount: {
    bankName: string;
    accountNumber: string;
    accountName: string;
  };
  sections: Array<{
    title: string;
    items: Array<{
      description: string;
      quantity: number | string | { toString(): string } | null;
      unit: string | null;
      unitPrice: bigint | number;
      amount: bigint | number;
    }>;
  }>;
};

const SHORT_MONTHS_ID = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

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

// Totals block: "Rp17.250.000"
function rupiah(value: number): string {
  return `${value < 0 ? "-" : ""}Rp${groupThousands(value)}`;
}

// Table rows: "Rp 6.000.000"
function rupiahSpaced(value: number): string {
  return `${value < 0 ? "-" : ""}Rp ${groupThousands(value)}`;
}

// Grand total: "IDR17.250.000"
function idr(value: number): string {
  return `${value < 0 ? "-" : ""}IDR${groupThousands(value)}`;
}

function formatQuantity(value: number | string | { toString(): string } | null): string {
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

function dateLong(iso: string): string {
  const [year, month, day] = iso.split("-");
  const monthLabel = SHORT_MONTHS_ID[Number(month) - 1] ?? month;
  return `${Number(day)} ${monthLabel} ${year}`;
}

export function buildInvoicePdfModel(source: PdfSource): InvoicePdfModel {
  const snap = (source.issuedSnapshot && typeof source.issuedSnapshot === "object"
    ? source.issuedSnapshot
    : null) as SnapshotShape | null;

  const issuer = {
    name: snap?.issuer?.name ?? source.issuer.name,
    tagline: snap?.issuer?.tagline !== undefined ? snap.issuer.tagline : source.issuer.tagline,
    website: snap?.issuer?.website !== undefined ? snap.issuer.website : source.issuer.website,
    contactPhone: snap?.issuer?.contactPhone !== undefined ? snap.issuer.contactPhone : source.issuer.contactPhone,
    accentColor: snap?.issuer?.accentColor ?? source.issuer.accentColor,
    paperColor: snap?.issuer?.paperColor ?? source.issuer.paperColor,
    logoWidth: source.logoWidth ?? snap?.issuer?.logoWidth ?? source.issuer.logoWidth ?? INVOICE_DEFAULT_LOGO_WIDTH,
    logoHeight: source.logoHeight ?? snap?.issuer?.logoHeight ?? source.issuer.logoHeight ?? INVOICE_DEFAULT_LOGO_HEIGHT,
    footerWidth: source.footerWidth ?? snap?.issuer?.footerWidth ?? source.issuer.footerWidth ?? INVOICE_DEFAULT_FOOTER_WIDTH,
    footerHeight: source.footerHeight ?? snap?.issuer?.footerHeight ?? source.issuer.footerHeight ?? INVOICE_DEFAULT_FOOTER_HEIGHT,
  };
  const docCode = snap?.issuer?.docCode ?? source.issuer.docCode;

  const billTo = {
    name: snap?.billTo?.name ?? source.customer.name,
    address: snap?.billTo?.address !== undefined ? snap.billTo.address : source.customer.address,
  };

  const paymentBank = {
    bankName: snap?.payment?.bankName ?? source.bankAccount.bankName,
    accountNumber: snap?.payment?.accountNumber ?? source.bankAccount.accountNumber,
    accountName: snap?.payment?.accountName ?? source.bankAccount.accountName,
  };

  const issueIso = toIso(source.issueDate);
  const dueIso = toIso(source.dueDate);
  const projectDateLabel = source.projectDate ? dateLong(toIso(source.projectDate)) : null;
  const projectDetailParts = [source.projectVenue?.trim() || null, projectDateLabel].filter(Boolean);
  const projectDetail = projectDetailParts.length ? projectDetailParts.join(" ") : null;

  const discountVal = toNum(source.discountAmount);
  const taxVal = toNum(source.taxAmount);

  return {
    docCode,
    number: source.number?.trim() || "DRAFT",
    issueDate: dateShort(issueIso),
    dueDate: dateShort(dueIso),
    issuer,
    billTo,
    project: {
      name: source.projectName,
      detail: projectDetail,
    },
    sections: source.sections.map((section, index) => ({
      numberLabel: String(index + 1).padStart(2, "0"),
      title: section.title,
      rows: section.items.map((item) => ({
        description: item.description,
        quantity: formatQuantity(item.quantity),
        unit: item.unit?.trim() || "",
        unitPrice: rupiahSpaced(toNum(item.unitPrice)),
        amount: rupiahSpaced(toNum(item.amount)),
      })),
    })),
    subtotal: rupiah(toNum(source.subtotal)),
    discount: discountVal > 0 ? rupiah(discountVal) : null,
    tax: taxVal > 0 ? rupiah(taxVal) : null,
    total: idr(toNum(source.total)),
    payment: {
      bankName: paymentBank.bankName,
      accountNumber: paymentBank.accountNumber,
      accountName: paymentBank.accountName,
      dueDate: dateShort(dueIso),
    },
    notes: source.notes?.trim() || null,
  };
}
