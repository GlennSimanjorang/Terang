import { z } from "zod";
import { isoToDate, MAX_MONEY, MAX_QUANTITY } from "@/lib/server/invoice-math";

export const isoDate = z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Gunakan format YYYY-MM-DD.").refine((value) => {
  try {
    isoToDate(value);
    return true;
  } catch {
    return false;
  }
}, "Tanggal tidak valid.");

const optionalIsoDate = z.union([z.literal(""), isoDate]).nullish();

const moneyInt = z.number()
  .int("Gunakan bilangan bulat.")
  .min(0, "Nilai tidak boleh negatif.")
  .max(MAX_MONEY, `Maksimal ${MAX_MONEY}.`);

const logoWidthNumber = z.number()
  .int("Gunakan bilangan bulat.")
  .min(40, "Lebar logo minimal 40 pt.")
  .max(340, "Lebar logo maksimal 340 pt.");

const logoHeightNumber = z.number()
  .int("Gunakan bilangan bulat.")
  .min(16, "Tinggi logo minimal 16 pt.")
  .max(120, "Tinggi logo maksimal 120 pt.");

const footerWidthNumber = z.number()
  .int("Gunakan bilangan bulat.")
  .min(40, "Lebar footer minimal 40 pt.")
  .max(340, "Lebar footer maksimal 340 pt.");

const footerHeightNumber = z.number()
  .int("Gunakan bilangan bulat.")
  .min(16, "Tinggi footer minimal 16 pt.")
  .max(80, "Tinggi footer maksimal 80 pt.");

const decimalNumber = (label: string) => z.number()
  .finite(`${label} harus berupa angka.`)
  .refine((value) => Math.abs(value * 100 - Math.round(value * 100)) <= 1e-6, `${label} maksimal 2 angka desimal.`)
  .min(0.01, "Minimal 0,01.")
  .max(MAX_QUANTITY, `Maksimal ${MAX_QUANTITY}.`);

const customerManualSchema = z.strictObject({
  name: z.string().trim().min(1, "Nama perusahaan / pelanggan wajib diisi.").max(160, "Maksimal 160 karakter."),
  contactName: z.string().trim().max(100, "Maksimal 100 karakter.").nullish(),
  address: z.string().trim().max(500, "Maksimal 500 karakter.").nullish(),
  phone: z.string().trim().max(40, "Maksimal 40 karakter.").nullish(),
});

const itemSchema = z.strictObject({
  description: z.string().trim().min(1, "Deskripsi item wajib diisi.").max(1000, "Maksimal 1000 karakter."),
  quantity: decimalNumber("Jumlah").nullish(),
  unit: z.string().trim().max(20, "Maksimal 20 karakter.").nullish(),
  freq: decimalNumber("Frekuensi").nullish(),
  freqUnit: z.string().trim().max(20, "Maksimal 20 karakter.").nullish(),
  unitPrice: moneyInt.optional(),
});

const sectionSchema = z.strictObject({
  sectionPrice: moneyInt.nullish(),
  title: z.string().trim().min(1, "Judul bagian wajib diisi.").max(80, "Maksimal 80 karakter."),
  items: z.array(itemSchema).min(1, "Setiap bagian minimal memiliki 1 item.").max(200, "Maksimal 200 item."),
});

const specItemSchema = z.strictObject({
  category: z.string().trim().min(1, "Kategori alat wajib diisi.").max(80, "Maksimal 80 karakter."),
  name: z.string().trim().min(1, "Nama alat wajib diisi.").max(200, "Maksimal 200 karakter."),
  quantity: decimalNumber("Jumlah").nullish(),
  unit: z.string().trim().max(20, "Maksimal 20 karakter.").nullish(),
  freq: decimalNumber("Frekuensi").nullish(),
  freqUnit: z.string().trim().max(20, "Maksimal 20 karakter.").nullish(),
});

export const invoiceInputSchema = z.strictObject({
  issuerId: z.string().trim().min(1, "Template wajib dipilih."),
  customer: customerManualSchema,
  issueDate: isoDate,
  dueDate: optionalIsoDate,
  projectName: z.string().trim().min(1, "Nama acara / proyek wajib diisi.").max(160, "Maksimal 160 karakter."),
  projectVenue: z.string().trim().max(160, "Maksimal 160 karakter.").nullish(),
  projectDate: optionalIsoDate,
  projectEndDate: optionalIsoDate,
  vatBps: z.number().int().min(0).max(9999).nullish(),
  pricingMode: z.enum(["ITEM", "PACKAGE", "SECTION"]).optional(),
  packagePrice: moneyInt.nullish(),
  // Retain the R03 request shape for receipt digests. The server applies template rules after issuer lookup.
  discountAmount: moneyInt.optional().default(0),
  logoWidth: logoWidthNumber.nullish(),
  logoHeight: logoHeightNumber.nullish(),
  footerWidth: footerWidthNumber.nullish(),
  footerHeight: footerHeightNumber.nullish(),
  notes: z.string().trim().max(1000, "Maksimal 1000 karakter.").nullish(),
  sections: z.array(sectionSchema).min(1, "Minimal 1 bagian item.").max(20, "Maksimal 20 bagian.")
    .superRefine((sections, context) => {
      const totalItems = sections.reduce((sum, section) => sum + section.items.length, 0);
      if (totalItems > 200) {
        context.addIssue({
          code: "custom",
          message: "Maksimal 200 item per invoice.",
        });
      }
    }),
  specs: z.array(specItemSchema).max(300, "Maksimal 300 item spesifikasi.").optional().default([]),
});

export type InvoiceInput = z.infer<typeof invoiceInputSchema>;
export type InvoiceSpecInput = z.infer<typeof specItemSchema>;

export const createInvoiceSchema = invoiceInputSchema.extend({ submissionId: z.string().uuid() });
export const editInvoiceSchema = invoiceInputSchema.extend({ revision: z.number().int().nonnegative() });
