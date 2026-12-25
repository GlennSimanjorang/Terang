// Pure invoice template definitions: no imports, only strip-able TypeScript syntax.

export const TEMPLATE_TERANG = "terang" as const;
export const TEMPLATE_PARATAXIS = "parataxis" as const;
export type InvoiceTemplateKey = typeof TEMPLATE_TERANG | typeof TEMPLATE_PARATAXIS;

export const TEMPLATE_THEME = {
  terang: {
    key: TEMPLATE_TERANG,
    label: "TERANG",
    accentColor: "#0070C0",
    paperColor: "#FFFFFF",
    textColor: "#000000",
    footerDateColor: "#7F7F7F",
    emailLinkColor: "#0000FF",
    numberStyle: "compact" as const, // e.g. Inv112
    defaultPrefix: "Inv",
  },
  parataxis: {
    key: TEMPLATE_PARATAXIS,
    label: "PARATAXIS",
    accentColor: "#C8FF2E",
    paperColor: "#F3F0E8",
    textColor: "#111111",
    footerDateColor: "#555555",
    emailLinkColor: "#111111",
    numberStyle: "year" as const, // e.g. INV/2026/0001
    defaultPrefix: "INV",
  },
} as const;

export const TERANG_STATIC_ASSETS = {
  logoUrl: "/assets/invoice/terang/logo.png",
  signatureUrl: "/assets/invoice/terang/signature.png",
} as const;

export function normalizeTemplateKey(value?: string | null): InvoiceTemplateKey | null {
  if (!value) return null;
  const lower = value.trim().toLowerCase();
  if (lower === TEMPLATE_TERANG) return TEMPLATE_TERANG;
  if (lower === TEMPLATE_PARATAXIS) return TEMPLATE_PARATAXIS;
  return null;
}

export function inferTemplateKey(issuer: {
  templateKey?: string | null;
  docCode?: string | null;
  name?: string | null;
}): InvoiceTemplateKey {
  const explicit = normalizeTemplateKey(issuer.templateKey);
  if (explicit) return explicit;
  const code = (issuer.docCode ?? "").trim().toUpperCase();
  const name = (issuer.name ?? "").trim().toUpperCase();
  if (code === "TRG" || name.includes("TERANG")) return TEMPLATE_TERANG;
  return TEMPLATE_PARATAXIS;
}

export function templateNumberStyle(key: InvoiceTemplateKey): "compact" | "year" {
  return TEMPLATE_THEME[key].numberStyle;
}

export function templateSequenceYear(key: InvoiceTemplateKey, issueDateIso: string): number {
  if (key === TEMPLATE_TERANG) return 0; // continuous sequence across years (Inv112, Inv113, ...)
  return Number(issueDateIso.slice(0, 4));
}

export type TermsSection = {
  number: number;
  title: string;
  items: readonly string[];
};

// Verbatim 10-point Syarat dan Ketentuan extracted from INVOICE-HEPIKA-GBK.pdf (page 3).
// Typo corrections applied per user decision:
// - "pihak ain" -> "pihak lain" (point 8.2)
// - Point 2 (PPN text) intentionally retained per refinement v2 §3.4.
export const TERANG_TERMS_PENDING_ASSET = false;
export const TERANG_TERMS_SECTIONS: readonly TermsSection[] = [
  {
    number: 1,
    title: "Ruang Lingkup Harga",
    items: [
      "Harga yang tercantum berlaku untuk satu (1) acara di lokasi yang sama.",
    ],
  },
  {
    number: 2,
    title: "Pajak dan Harga",
    items: [
      "Semua harga yang tercantum merupakan harga nett dan belum termasuk Pajak Pertambahan Nilai (PPN) sesuai dengan ketentuan peraturan yang berlaku.",
    ],
  },
  {
    number: 3,
    title: "Ketentuan Pembayaran",
    items: [
      "3.1. Untuk skema tanpa uang muka (DP 0%), pelunasan wajib dilakukan maksimal 1 (satu) minggu sebelum acara berlangsung.",
      "3.2. Untuk skema dengan uang muka 50% (DP 50%), pelunasan wajib dilakukan maksimal 2 (dua) minggu sebelum acara berlangsung.",
    ],
  },
  {
    number: 4,
    title: "Biaya Tambahan (Add Cost)",
    items: [
      "Setiap item atau layanan yang tidak tercantum dalam daftar penawaran akan dikenakan biaya tambahan, yang akan diinformasikan dan disetujui oleh pihak penyewa sebelum atau sesudah pelaksanaan.",
    ],
  },
  {
    number: 5,
    title: "Pembatalan Acara",
    items: [
      "5.1. Pembatalan oleh penyewa yang dilakukan lebih dari 14 hari sebelum acara tidak dikenakan biaya pembatalan.",
      "5.2. Pembatalan yang dilakukan 7–14 hari sebelum acara akan dikenakan biaya pembatalan sebesar 50% dari total nilai transaksi.",
      "5.3. Pembatalan kurang dari 7 hari sebelum acara akan dikenakan biaya penuh (100%).",
    ],
  },
  {
    number: 6,
    title: "Perubahan Jadwal",
    items: [
      "Perubahan jadwal acara dapat dilakukan maksimal 7 (tujuh) hari sebelum tanggal pelaksanaan, dan disesuaikan dengan ketersediaan alat dan jadwal tim.",
    ],
  },
  {
    number: 7,
    title: "Tanggung Jawab dan Kerusakan",
    items: [
      "7.1. Penyewa bertanggung jawab atas kerusakan atau kehilangan alat selama masa sewa berlangsung.",
      "7.2. Biaya perbaikan atau penggantian akan dibebankan sesuai dengan nilai kerusakan atau harga pengganti alat tersebut.",
    ],
  },
  {
    number: 8,
    title: "Penggunaan Alat dan Layanan",
    items: [
      "8.1. Alat dan jasa yang disewakan hanya boleh digunakan untuk tujuan yang telah disepakati bersama.",
      "8.2. Dilarang memindahkan, meminjamkan, atau menyewakan kembali kepada pihak lain tanpa izin tertulis dari penyedia jasa.",
    ],
  },
  {
    number: 9,
    title: "Force Majeure",
    items: [
      "Pihak penyedia tidak bertanggung jawab atas keterlambatan atau kegagalan pelaksanaan layanan yang disebabkan oleh keadaan di luar kendali, seperti bencana alam, gangguan teknis besar, kebijakan pemerintah, atau kondisi darurat lainnya.",
    ],
  },
  {
    number: 10,
    title: "Persetujuan",
    items: [
      "Dengan melakukan pemesanan, penyewa dianggap telah membaca, memahami, dan menyetujui seluruh syarat dan ketentuan yang tercantum di atas.",
    ],
  },
];
