import { validationError } from "./api";
import type { BankAccount, Customer, Issuer } from "@prisma/client";
import { z } from "zod";
import { inferTemplateKey, templateNumberStyle, type InvoiceTemplateKey } from "@/lib/server/invoice-templates";

const prefixPattern = /^[A-Za-z0-9_-]{1,16}$/;
const optionalEmail = z.union([
  z.literal(""),
  z.string().trim().email("Format email tidak valid.").max(160, "Maksimal 160 karakter."),
]).nullish();

export const issuerSettingsBankSchema = z.strictObject({
  bankName: z.string().trim().min(1, "Nama bank wajib diisi.").max(60, "Maksimal 60 karakter."),
  accountNumber: z.string().trim().min(1, "Nomor rekening wajib diisi.").max(40, "Maksimal 40 karakter."),
  accountName: z.string().trim().min(1, "Nama pemilik rekening wajib diisi.").max(100, "Maksimal 100 karakter."),
});

export const sequenceUpdateSchema = z.strictObject({
  expectedPrefix: z.string(),
  expectedLastNumber: z.number().int().nonnegative(),
  numberPrefix: z.string().trim().regex(prefixPattern, "Gunakan 1-16 huruf, angka, - atau _."),
  year: z.number().int("Gunakan bilangan bulat.").min(0, "Minimal 0.").max(2100, "Maksimal 2100."),
  nextNumber: z.number().int("Gunakan bilangan bulat.").min(1, "Minimal 1.").max(999_999_999, "Terlalu besar."),
});

// Only user-editable invoice settings per refinement v2 §3.8.
// Template settings exclude design overrides. Only TERANG accepts signature changes.
export const issuerSettingsUpdateSchema = z.strictObject({
  name: z.string().trim().min(1, "Nama usaha wajib diisi.").max(120, "Maksimal 120 karakter.").optional(),
  ownerName: z.string().trim().max(120, "Maksimal 120 karakter.").nullish(),
  address: z.string().trim().max(500, "Maksimal 500 karakter.").nullish(),
  email: optionalEmail,
  logoMediaId: z.string().min(1).nullish(),
  signatureMediaId: z.string().min(1).nullish(),
  website: z.string().trim().max(120, "Maksimal 120 karakter.").nullish(),
  contactName: z.string().trim().max(120, "Maksimal 120 karakter.").nullish(),
  contactPhone: z.string().trim().max(40, "Maksimal 40 karakter.").nullish(),
  contactEmail: optionalEmail,
  signatoryName: z.string().trim().max(120, "Maksimal 120 karakter.").nullish(),
  signatoryCity: z.string().trim().max(80, "Maksimal 80 karakter.").nullish(),
  numbering: sequenceUpdateSchema.optional(),
  bankAccount: issuerSettingsBankSchema.optional(),
});

type IssuerSettingsWrite = z.infer<typeof issuerSettingsUpdateSchema>;

const blankToNull = (value: string | null | undefined) => (value === undefined ? undefined : value === "" ? null : value);

export function issuerSettingsData(body: IssuerSettingsWrite, issuer: Issuer) {
  const isTerang = inferTemplateKey(issuer) === "terang";
  if (!isTerang && (body.signatureMediaId || body.signatoryName || body.signatoryCity)) {
    validationError("signatureMediaId", "Tanda tangan hanya untuk TERANG. Signatures are only available for TERANG.");
  }
  return {
    name: body.name,
    ownerName: blankToNull(body.ownerName),
    address: blankToNull(body.address),
    email: blankToNull(body.email),
    logoMediaId: body.logoMediaId,
    website: blankToNull(body.website),
    contactName: blankToNull(body.contactName),
    contactPhone: blankToNull(body.contactPhone),
    contactEmail: blankToNull(body.contactEmail),
    ...(isTerang && {
      signatureMediaId: body.signatureMediaId,
      signatoryName: blankToNull(body.signatoryName),
      signatoryCity: blankToNull(body.signatoryCity),
    }),
  };
}

export type IssuerWithRelations = Issuer & {
  bankAccounts?: BankAccount[];
};

export type IssuerSettingsDto = {
  id: string;
  templateKey: InvoiceTemplateKey;
  numberStyle: "compact" | "year";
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
  docCode: string;
  numberPrefix: string;
  defaultTermsDays: number;
  accentColor: string;
  paperColor: string;
  logoMediaId: string | null;
  logoWidth: number;
  logoHeight: number;
  signatureMediaId: string | null;
  footerMediaId: string | null;
  footerWidth: number;
  footerHeight: number;
  isArchived: boolean;
  bankAccount: {
    id: string;
    bankName: string;
    accountNumber: string;
    accountName: string;
  } | null;
  createdAt: string;
  updatedAt: string;
};

export function pickPrimaryBankAccount(accounts?: BankAccount[]) {
  if (!accounts?.length) return null;
  const active = accounts.filter((a) => !a.isArchived);
  return active.find((a) => a.isDefault) ?? active[0] ?? accounts[0];
}

export function issuerDto(row: IssuerWithRelations): IssuerSettingsDto {
  const templateKey = inferTemplateKey(row);
  const bank = pickPrimaryBankAccount(row.bankAccounts);
  return {
    id: row.id,
    templateKey,
    numberStyle: templateNumberStyle(templateKey),
    name: row.name,
    ownerName: row.ownerName,
    address: row.address,
    email: row.email,
    tagline: row.tagline,
    website: row.website,
    contactName: row.contactName,
    contactPhone: row.contactPhone,
    contactEmail: row.contactEmail,
    signatoryName: row.signatoryName,
    signatoryCity: row.signatoryCity,
    docCode: row.docCode,
    numberPrefix: row.numberPrefix,
    defaultTermsDays: row.defaultTermsDays,
    accentColor: row.accentColor,
    paperColor: row.paperColor,
    logoMediaId: row.logoMediaId,
    logoWidth: row.logoWidth,
    logoHeight: row.logoHeight,
    signatureMediaId: row.signatureMediaId,
    footerMediaId: row.footerMediaId,
    footerWidth: row.footerWidth,
    footerHeight: row.footerHeight,
    isArchived: row.isArchived,
    bankAccount: bank
      ? {
          id: bank.id,
          bankName: bank.bankName,
          accountNumber: bank.accountNumber,
          accountName: bank.accountName,
        }
      : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function sequenceDto(row: { year: number; lastNumber: number }) {
  return { year: row.year, lastNumber: row.lastNumber, nextNumber: row.lastNumber + 1 };
}

export function bankAccountDto(row: BankAccount) {
  return {
    id: row.id,
    issuerId: row.issuerId,
    bankName: row.bankName,
    accountNumber: row.accountNumber,
    accountName: row.accountName,
    isDefault: row.isDefault,
    isArchived: row.isArchived,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export const bankAccountUpdateSchema = z.strictObject({
  bankName: z.string().trim().min(1, "Nama bank wajib diisi.").max(60, "Maksimal 60 karakter."),
  accountNumber: z.string().trim().min(1, "Nomor rekening wajib diisi.").max(40, "Maksimal 40 karakter."),
  accountName: z.string().trim().min(1, "Nama pemilik rekening wajib diisi.").max(100, "Maksimal 100 karakter."),
}).partial();

export function customerDto(row: Customer) {
  return {
    id: row.id,
    name: row.name,
    address: row.address,
    contactName: row.contactName,
    email: row.email,
    phone: row.phone,
    taxId: row.taxId,
    isArchived: row.isArchived,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
