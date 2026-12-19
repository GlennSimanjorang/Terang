import type { BankAccount, Customer, Issuer } from "@prisma/client";
import { z } from "zod";

const hexColor = /^#[0-9A-Fa-f]{6}$/;
const code = /^[A-Z0-9]{1,10}$/;
const mediaId = z.string().trim().min(1, "Media tidak valid.").nullish();

const issuerShape = {
  name: z.string().trim().min(1, "Nama penerbit wajib diisi.").max(80, "Maksimal 80 karakter."),
  tagline: z.string().trim().max(160, "Maksimal 160 karakter.").nullish(),
  website: z.string().trim().max(120, "Maksimal 120 karakter.").nullish(),
  contactPhone: z.string().trim().max(30, "Maksimal 30 karakter.").nullish(),
  docCode: z.string().trim().regex(code, "Gunakan 1-10 huruf kapital atau angka."),
  numberPrefix: z.string().trim().regex(code, "Gunakan 1-10 huruf kapital atau angka."),
  defaultTermsDays: z.number().int("Gunakan bilangan bulat.").min(0, "Minimal 0.").max(365, "Maksimal 365."),
  accentColor: z.string().trim().regex(hexColor, "Gunakan warna heksadesimal seperti #C8FF2E."),
  paperColor: z.string().trim().regex(hexColor, "Gunakan warna heksadesimal seperti #F3F0E8."),
  logoMediaId: mediaId,
  logoWidth: z.number().int("Gunakan bilangan bulat.").min(40, "Minimal 40.").max(340, "Maksimal 340."),
  logoHeight: z.number().int("Gunakan bilangan bulat.").min(16, "Minimal 16.").max(120, "Maksimal 120."),
  signatureMediaId: mediaId,
  footerMediaId: mediaId,
  footerWidth: z.number().int("Gunakan bilangan bulat.").min(40, "Minimal 40.").max(340, "Maksimal 340."),
  footerHeight: z.number().int("Gunakan bilangan bulat.").min(16, "Minimal 16.").max(80, "Maksimal 80."),
};

// Only name and docCode are required on create; the other fields fall back to database defaults.
export const issuerCreateSchema = z.strictObject({
  ...issuerShape,
  numberPrefix: issuerShape.numberPrefix.optional(),
  defaultTermsDays: issuerShape.defaultTermsDays.optional(),
  accentColor: issuerShape.accentColor.optional(),
  paperColor: issuerShape.paperColor.optional(),
  logoWidth: issuerShape.logoWidth.optional(),
  logoHeight: issuerShape.logoHeight.optional(),
  footerWidth: issuerShape.footerWidth.optional(),
  footerHeight: issuerShape.footerHeight.optional(),
});

export const issuerUpdateSchema = z.strictObject({ ...issuerShape, isArchived: z.boolean() }).partial();

export const sequenceUpdateSchema = z.strictObject({
  year: z.number().int("Gunakan bilangan bulat.").min(2000, "Minimal 2000.").max(2100, "Maksimal 2100."),
  nextNumber: z.number().int("Gunakan bilangan bulat.").min(1, "Minimal 1.").max(999_999_999, "Terlalu besar."),
});

type IssuerWrite = Partial<{
  name: string;
  tagline: string | null;
  website: string | null;
  contactPhone: string | null;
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
}>;

const blankToNull = (value: string | null | undefined) => (value === undefined ? undefined : value === "" ? null : value);

export function issuerData(body: IssuerWrite) {
  return {
    name: body.name,
    tagline: blankToNull(body.tagline),
    website: blankToNull(body.website),
    contactPhone: blankToNull(body.contactPhone),
    docCode: body.docCode,
    numberPrefix: body.numberPrefix,
    defaultTermsDays: body.defaultTermsDays,
    accentColor: body.accentColor,
    paperColor: body.paperColor,
    logoMediaId: body.logoMediaId,
    logoWidth: body.logoWidth,
    logoHeight: body.logoHeight,
    signatureMediaId: body.signatureMediaId,
    footerMediaId: body.footerMediaId,
    footerWidth: body.footerWidth,
    footerHeight: body.footerHeight,
    isArchived: body.isArchived,
  };
}

export function issuerMediaReferences(body: IssuerWrite) {
  const references: Array<{ path: string; id: string }> = [];
  for (const key of ["logoMediaId", "signatureMediaId", "footerMediaId"] as const) {
    const id = body[key];
    if (id) references.push({ path: key, id });
  }
  return references;
}

export function issuerDto(row: Issuer) {
  return {
    id: row.id,
    name: row.name,
    tagline: row.tagline,
    website: row.website,
    contactPhone: row.contactPhone,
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
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function sequenceDto(row: { year: number; lastNumber: number }) {
  return { year: row.year, lastNumber: row.lastNumber, nextNumber: row.lastNumber + 1 };
}

const bankAccountShape = {
  bankName: z.string().trim().min(1, "Nama bank wajib diisi.").max(60, "Maksimal 60 karakter."),
  accountNumber: z.string().trim().min(1, "Nomor rekening wajib diisi.").max(40, "Maksimal 40 karakter."),
  accountName: z.string().trim().min(1, "Nama pemilik rekening wajib diisi.").max(100, "Maksimal 100 karakter."),
  isDefault: z.boolean().optional(),
};

export const bankAccountCreateSchema = z.strictObject({
  issuerId: z.string().trim().min(1, "Penerbit wajib dipilih."),
  ...bankAccountShape,
});

export const bankAccountUpdateSchema = z.strictObject({
  ...bankAccountShape,
  isArchived: z.boolean(),
}).partial();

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

const customerEmail = z.union([
  z.literal(""),
  z.string().trim().email("Format email tidak valid.").max(160, "Maksimal 160 karakter."),
]).nullish();

const customerShape = {
  name: z.string().trim().min(1, "Nama pelanggan wajib diisi.").max(160, "Maksimal 160 karakter."),
  address: z.string().trim().max(500, "Maksimal 500 karakter.").nullish(),
  contactName: z.string().trim().max(100, "Maksimal 100 karakter.").nullish(),
  email: customerEmail,
  phone: z.string().trim().max(30, "Maksimal 30 karakter.").nullish(),
  taxId: z.string().trim().max(40, "Maksimal 40 karakter.").nullish(),
};

export const customerCreateSchema = z.strictObject(customerShape);

export const customerUpdateSchema = z.strictObject({
  ...customerShape,
  isArchived: z.boolean(),
}).partial();

type CustomerWrite = Partial<{
  name: string;
  address: string | null;
  contactName: string | null;
  email: string | null;
  phone: string | null;
  taxId: string | null;
  isArchived: boolean;
}>;

export function customerData(body: CustomerWrite) {
  return {
    name: body.name,
    address: blankToNull(body.address),
    contactName: blankToNull(body.contactName),
    email: blankToNull(body.email),
    phone: blankToNull(body.phone),
    taxId: blankToNull(body.taxId),
    isArchived: body.isArchived,
  };
}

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
