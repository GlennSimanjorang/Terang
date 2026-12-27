import { createHash } from "node:crypto";
import { InvoicePdfWrite, removeInvoicePdf, renderInvoiceDocument } from "./invoice-pdf-storage";
import { allocateInvoiceNumber, lockNumbering, nextAvailable } from "@/lib/server/invoice-numbering";
import { Prisma } from "@prisma/client";
import { ApiError, notFound, validationError } from "@/lib/server/api";
import { prisma } from "@/lib/server/db";
import {
  dateToIso,
  grossUp,
  isoToDate,
  lineAmount,
  moneyToNumber,
  hasLegacyBilling,
} from "@/lib/server/invoice-math";
import { buildInvoicePdfModel, INVOICE_DEFAULT_LOGO_WIDTH, INVOICE_DEFAULT_LOGO_HEIGHT, INVOICE_DEFAULT_FOOTER_WIDTH, INVOICE_DEFAULT_FOOTER_HEIGHT, type InvoicePdfModel } from "@/lib/server/invoice-pdf-model";
import type { InvoiceInput } from "@/lib/server/invoice-schemas";
import {
  inferTemplateKey,
  normalizeTemplateKey,
  TEMPLATE_THEME,
  type InvoiceTemplateKey,
} from "@/lib/server/invoice-templates";
import { paginationParams, singleQueryParam } from "@/lib/server/query";

export const invoiceInclude = {
  issuer: {
    include: {
      bankAccounts: {
        orderBy: [{ isDefault: "desc" }, { id: "asc" }],
      },
    },
  },
  customer: true,
  bankAccount: true,
  sections: {
    orderBy: [{ order: "asc" }, { id: "asc" }],
    include: {
      items: {
        orderBy: [{ order: "asc" }, { id: "asc" }],
      },
    },
  },
  specs: {
    orderBy: [{ order: "asc" }, { id: "asc" }],
  },
} satisfies Prisma.InvoiceInclude;

export type InvoiceRecord = Prisma.InvoiceGetPayload<{ include: typeof invoiceInclude }>;

export type InvoiceSummaryDto = {
  id: string;
  number: string | null;
  numberIsCustom: boolean;
  issuerId: string;
  templateKey: InvoiceTemplateKey;
  issueDate: string;
  dueDate: string | null;
  projectName: string;
  projectVenue: string | null;
  projectEndDate: string | null;
  projectDate: string | null;
  pricingMode: InvoiceRecord["pricingMode"];
  packagePrice: number | null;
  subtotal: number;
  vatBps: number | null;
  taxAmount: number;
  discountAmount: number;
  total: number;
  logoWidth: number | null;
  logoHeight: number | null;
  footerWidth: number | null;
  footerHeight: number | null;
  notes: string | null;
  createdAt: string;
  revision: number;
  updatedAt: string;
  issuer: { id: string; name: string; docCode: string; templateKey: InvoiceTemplateKey; numberPrefix: string };
  customer: {
    name: string;
    contactName: string | null;
    address: string | null;
    phone: string | null;
  };
};

export type InvoiceDto = InvoiceSummaryDto & {
  pdfSource: "legacy" | "reconstructed" | "original";
  issuer: InvoiceSummaryDto["issuer"] & {
    logoMediaId: string | null;
    signatureMediaId: string | null;
    footerMediaId: string | null;
  };
  preview: InvoicePdfModel;
  sections: Array<{
    sectionPrice: number | null;
    id: string;
    order: number;
    title: string;
    items: Array<{
      id: string;
      order: number;
      description: string;
      quantity: number | null;
      unit: string | null;
      freq: number | null;
      freqUnit: string | null;
      unitPrice: number;
      amount: number;
    }>;
  }>;
  specs: Array<{
    id: string;
    order: number;
    category: string;
    name: string;
    quantity: number | null;
    unit: string | null;
    freq: number | null;
    freqUnit: string | null;
  }>;
};

type SummaryRecord = Prisma.InvoiceGetPayload<{
  include: {
    issuer: { select: { id: true; name: true; docCode: true; templateKey: true; numberPrefix: true } };
    customer: { select: { name: true; contactName: true; address: true; phone: true } };
  };
}>;

const blankToNull = (value: string | null | undefined) => (!value ? null : value);

export function invoiceSummaryDto(record: SummaryRecord): InvoiceSummaryDto {
  const templateKey = inferTemplateKey(record.issuer);
  const customerName = record.customerName?.trim() || record.customer?.name || "—";
  return {
    id: record.id,
    number: record.number,
    numberIsCustom: record.numberIsCustom,
    issuerId: record.issuerId,
    templateKey,
    issueDate: dateToIso(record.issueDate),
    dueDate: record.dueDate ? dateToIso(record.dueDate) : null,
    projectName: record.projectName,
    projectVenue: record.projectVenue,
    projectEndDate: record.projectEndDate ? dateToIso(record.projectEndDate) : null,
    projectDate: record.projectDate ? dateToIso(record.projectDate) : null,
    pricingMode: record.pricingMode,
    packagePrice: record.packagePrice === null ? null : moneyToNumber(record.packagePrice),
    subtotal: moneyToNumber(record.subtotal),
    vatBps: record.vatBps,
    taxAmount: moneyToNumber(record.taxAmount),
    discountAmount: moneyToNumber(record.discountAmount),
    total: moneyToNumber(record.total),
    logoWidth: record.logoWidth,
    logoHeight: record.logoHeight,
    footerWidth: record.footerWidth,
    footerHeight: record.footerHeight,
    notes: record.notes,
    createdAt: record.createdAt.toISOString(),
    revision: record.revision,
    updatedAt: record.updatedAt.toISOString(),
    issuer: {
      id: record.issuer.id,
      name: record.issuer.name,
      docCode: record.issuer.docCode,
      numberPrefix: record.issuer.numberPrefix,
      templateKey,
    },
    customer: {
      name: customerName,
      contactName: record.customerPic ?? record.customer?.contactName ?? null,
      address: record.customerAddress ?? record.customer?.address ?? null,
      phone: record.customerPhone ?? record.customer?.phone ?? null,
    },
  };
}

export function invoiceDto(record: InvoiceRecord): InvoiceDto {
  const summary = invoiceSummaryDto(record);
  return {
    ...summary,
    pdfSource: record.pdfKey === null ? "legacy" : record.pdfReconstructed ? "reconstructed" : "original",
    issuer: {
      ...summary.issuer,
      logoMediaId: record.issuer.logoMediaId,
      signatureMediaId: record.issuer.signatureMediaId,
      footerMediaId: record.issuer.footerMediaId,
    },
    preview: buildInvoicePdfModel(record),
    sections: record.sections.map((section) => ({
      sectionPrice: section.sectionPrice === null ? null : moneyToNumber(section.sectionPrice),
      id: section.id,
      order: section.order,
      title: section.title,
      items: section.items.map((item) => ({
        id: item.id,
        order: item.order,
        description: item.description,
        quantity: item.quantity !== null ? Number(item.quantity) : null,
        unit: item.unit,
        freq: item.freq !== null ? Number(item.freq) : null,
        freqUnit: item.freqUnit,
        unitPrice: moneyToNumber(item.unitPrice),
        amount: moneyToNumber(item.amount),
      })),
    })),
    specs: record.specs.map((spec) => ({
      id: spec.id,
      order: spec.order,
      category: spec.category,
      name: spec.name,
      quantity: spec.quantity !== null ? Number(spec.quantity) : null,
      unit: spec.unit,
      freq: spec.freq !== null ? Number(spec.freq) : null,
      freqUnit: spec.freqUnit,
    })),
  };
}

async function invoiceTransaction<Result>(run: (db: Prisma.TransactionClient) => Promise<Result>) {
  try {
    return await prisma.$transaction(run, { isolationLevel: "ReadCommitted", timeout: 30000 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError &&
      (error.code === "P2034" || (error.code === "P2010" && ["40001", "40P01", "55P03"].includes(String(error.meta?.code))))) {
      throw new ApiError(409, "CONFLICT", "Invoice sedang diperbarui. Muat ulang dan coba lagi.");
    }
    throw error;
  }
}

async function resolveIssuerAndBank(db: Prisma.TransactionClient, issuerId: string) {
  const issuer = await db.issuer.findUnique({
    where: { id: issuerId },
    include: {
      bankAccounts: {
        orderBy: [{ isDefault: "desc" }, { id: "asc" }],
      },
    },
  });
  if (!issuer || issuer.isArchived) {
    validationError("issuerId", "Template penerbit tidak ditemukan.");
  }
  const activeBanks = issuer.bankAccounts.filter((account) => !account.isArchived);
  const bankAccount = activeBanks.find((account) => account.isDefault) ?? activeBanks[0] ?? issuer.bankAccounts[0];
  if (!bankAccount) {
    validationError("issuerId", "Rekening bank untuk template ini belum diatur di Pengaturan.");
  }
  return { issuer, bankAccount };
}

function buildPreparedLinesAndTotals(
  input: InvoiceInput,
  templateKey: InvoiceTemplateKey,
) {
  const pricingMode = input.pricingMode ?? (templateKey === "terang" ? "ITEM" : "PACKAGE");
  if (templateKey === "terang" && pricingMode !== "ITEM") {
    validationError("pricingMode", "TERANG hanya mendukung harga per item.");
  }
  if ((pricingMode === "PACKAGE") !== (input.packagePrice != null)) {
    validationError("packagePrice", "Harga paket wajib dan hanya berlaku untuk mode paket.");
  }
  const packagePrice = input.packagePrice == null ? null : BigInt(input.packagePrice);
  if (input.projectEndDate && (!input.projectDate || input.projectEndDate < input.projectDate)) {
    validationError("projectEndDate", "Tanggal akhir harus sama atau setelah tanggal mulai.");
  }
  const dueDate = input.dueDate || null;
  if (dueDate && dueDate < input.issueDate) {
    validationError("dueDate", "Tanggal jatuh tempo tidak boleh sebelum tanggal invoice.");
  }

  const allAmounts: number[] = [];
  if (input.packagePrice != null) allAmounts.push(input.packagePrice);
  input.sections.forEach((section, index) => {
    if ((pricingMode === "SECTION") !== (section.sectionPrice != null)) {
      validationError(`sections.${index}.sectionPrice`, "Harga bagian wajib dan hanya berlaku untuk mode per bagian.");
    }
    if (section.sectionPrice != null) allAmounts.push(section.sectionPrice);
  });
  const preparedSections = input.sections.map((section, sectionIndex) => ({
    order: (sectionIndex + 1) * 10,
    title: section.title,
    sectionPrice: section.sectionPrice == null ? null : BigInt(section.sectionPrice),
    items: section.items.map((item, itemIndex) => {
      const quantity = item.quantity ?? null;
      const freq = templateKey === "terang" ? item.freq ?? null : null;
      if (pricingMode === "ITEM" ? item.unitPrice == null : !!item.unitPrice) {
        validationError(`sections.${sectionIndex}.items.${itemIndex}.unitPrice`, "Periksa harga item sesuai mode.");
      }
      const unitPrice = item.unitPrice ?? 0;
      let amount: number;
      try {
        amount = lineAmount(quantity, unitPrice, freq ?? 1);
      } catch (error) {
        validationError(
          `sections.${sectionIndex}.items.${itemIndex}.unitPrice`,
          error instanceof Error ? error.message : "Nominal item tidak valid.",
        );
      }
      if (pricingMode === "ITEM") allAmounts.push(amount);
      return {
        order: (itemIndex + 1) * 10,
        description: item.description,
        quantity,
        unit: blankToNull(item.unit),
        freq,
        freqUnit: templateKey === "terang" ? blankToNull(item.freqUnit) : null,
        unitPrice: BigInt(unitPrice),
        amount: BigInt(amount),
      };
    }),
  }));

  const vatBps = input.vatBps ?? null;
  if (templateKey === "terang" && vatBps !== null) validationError("vatBps", "VAT hanya untuk PARATAXIS.");
  const discountAmount = 0;
  let totals: ReturnType<typeof grossUp>;
  try {
    // PPN is completely removed: always 0 tax for saved invoices.
    totals = grossUp(allAmounts, vatBps);
  } catch (error) {
    validationError(
      "discountAmount",
      error instanceof Error ? error.message : "Total invoice tidak valid.",
    );
  }

  const preparedSpecs = templateKey === "terang"
    ? (input.specs ?? []).map((spec, index) => ({
        order: (index + 1) * 10,
        category: spec.category,
        name: spec.name,
        quantity: spec.quantity ?? null,
        unit: blankToNull(spec.unit),
        freq: spec.freq ?? null,
        freqUnit: blankToNull(spec.freqUnit),
      }))
    : [];

  return {
    issueDate: isoToDate(input.issueDate),
    dueDate: dueDate ? isoToDate(dueDate) : null,
    projectVenue: blankToNull(input.projectVenue),
    projectEndDate: input.projectEndDate ? isoToDate(input.projectEndDate) : null,
    projectDate: input.projectDate ? isoToDate(input.projectDate) : null,
    notes: templateKey === "terang" ? blankToNull(input.notes?.split(/\r?\n/).map(line => line.trim()).filter(Boolean).join("\n")) : blankToNull(input.notes),
    pricingMode,
    packagePrice,
    subtotal: BigInt(totals.subtotal),
    discountAmount: BigInt(discountAmount),
    vatBps,
    taxAmount: BigInt(totals.taxAmount),
    total: BigInt(totals.total),
    sections: preparedSections,
    specs: preparedSpecs,
  };
}

function buildSnapshot(
  issuer: InvoiceRecord["issuer"],
  bankAccount: InvoiceRecord["bankAccount"],
  customer: InvoiceInput["customer"],
  sizes: { logoWidth: number | null; logoHeight: number | null; footerWidth: number | null; footerHeight: number | null },
) {
  const templateKey = inferTemplateKey(issuer);
  const theme = TEMPLATE_THEME[templateKey];
  return {
    issuer: {
      templateKey,
      name: issuer.name,
      ownerName: issuer.ownerName,
      address: issuer.address,
      email: issuer.email,
      tagline: null,
      website: issuer.website,
      contactName: issuer.contactName,
      contactPhone: issuer.contactPhone,
      contactEmail: issuer.contactEmail,
      signatoryName: templateKey === "terang" ? issuer.signatoryName : null,
      signatoryCity: templateKey === "terang" ? issuer.signatoryCity : null,
      docCode: templateKey === "terang" ? "TRG" : "PRT",
      accentColor: templateKey === "terang" ? theme.accentColor : issuer.accentColor,
      paperColor: templateKey === "terang" ? theme.paperColor : issuer.paperColor,
      logoWidth: sizes.logoWidth ?? INVOICE_DEFAULT_LOGO_WIDTH,
      logoHeight: sizes.logoHeight ?? INVOICE_DEFAULT_LOGO_HEIGHT,
      footerWidth: sizes.footerWidth ?? INVOICE_DEFAULT_FOOTER_WIDTH,
      footerHeight: sizes.footerHeight ?? INVOICE_DEFAULT_FOOTER_HEIGHT,
    },
    billTo: {
      name: customer.name,
      contactName: blankToNull(customer.contactName),
      address: blankToNull(customer.address),
      phone: blankToNull(customer.phone),
    },
    payment: {
      bankName: bankAccount.bankName,
      accountNumber: bankAccount.accountNumber,
      accountName: bankAccount.accountName,
    },
  };
}

async function saveInvoice(run: (db: Prisma.TransactionClient, pdf: InvoicePdfWrite) => Promise<InvoiceRecord>) {
  const pdf = new InvoicePdfWrite();
  let committed = false;
  try {
    const record = await invoiceTransaction(db => run(db, pdf));
    committed = true;
    return invoiceDto(record);
  } finally {
    await pdf.cleanup(committed);
  }
}

export async function createInvoice(input: InvoiceInput, userId: string, key: string): Promise<InvoiceDto> {
  return saveInvoice(async (db, pdf) => {
    // Strict Zod objects emit fields in schema order. Serialize retries across issuers.
    const digest = createHash("sha256").update(JSON.stringify(input)).digest("hex");
    await db.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
    const receipt = await db.invoiceSubmission.findUnique({ where: { key } });
    if (receipt) {
      if (receipt.userId !== userId || receipt.digest !== digest) {
        throw new ApiError(409, "SUBMISSION_CONFLICT", "ID pengiriman sudah digunakan.");
      }
      const saved = await db.invoice.findUnique({ where: { id: receipt.invoiceId }, include: invoiceInclude });
      if (!saved) throw new ApiError(409, "SUBMISSION_DELETED", "Invoice sudah dihapus.");
      return saved;
    }
    await lockNumbering(db, input.issuerId);
    const { issuer, bankAccount } = await resolveIssuerAndBank(db, input.issuerId);
    const templateKey = inferTemplateKey(issuer);
    const prepared = buildPreparedLinesAndTotals(input, templateKey);
    const number = await allocateInvoiceNumber(db, issuer, input.issueDate);
    const issuedSnapshot = buildSnapshot(issuer, bankAccount, input.customer, {
      logoWidth: null,
      logoHeight: null,
      footerWidth: null,
      footerHeight: null,
    });

    try {
      const saved = await db.invoice.create({
        data: {
          issuerId: issuer.id,
          bankAccountId: bankAccount.id,
          customerId: null,
          customerName: input.customer.name,
          customerPic: blankToNull(input.customer.contactName),
          customerAddress: blankToNull(input.customer.address),
          customerPhone: blankToNull(input.customer.phone),
          number,
          numberIsCustom: false,
          status: "issued",
          issuedAt: new Date(),
          issuedSnapshot,
          issueDate: prepared.issueDate,
          dueDate: prepared.dueDate,
          projectName: input.projectName,
          projectVenue: prepared.projectVenue,
          projectEndDate: prepared.projectEndDate,
          projectDate: prepared.projectDate,
          pricingMode: prepared.pricingMode,
          packagePrice: prepared.packagePrice,
          subtotal: prepared.subtotal,
          discountAmount: prepared.discountAmount,
          vatBps: prepared.vatBps,
          taxAmount: prepared.taxAmount,
          total: prepared.total,
          notes: prepared.notes,
          createdById: userId,
          sections: {
            create: prepared.sections.map((section) => ({
              order: section.order,
              title: section.title,
              sectionPrice: section.sectionPrice,
              items: { create: section.items },
            })),
          },
          specs: prepared.specs.length
            ? { create: prepared.specs }
            : undefined,
        },
        include: invoiceInclude,
      });
      await db.invoiceSubmission.create({ data: { key, userId, digest, invoiceId: saved.id } });
      return pdf.publish(db, saved);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ApiError(409, "NUMBER_EXISTS", "Nomor invoice sudah digunakan.");
      }
      throw error;
    }
  });
}

async function prepareEdit(db: Prisma.TransactionClient, id: string, input: InvoiceInput) {
  const existing = await db.invoice.findUnique({
    where: { id },
    include: {
      issuer: { include: { bankAccounts: true } },
      bankAccount: true,
      sections: invoiceInclude.sections,
    },
  });
  if (!existing) notFound("Invoice tidak ditemukan.");
  if (existing.status === "void") {
    throw new ApiError(404, "NOT_FOUND", "Invoice tidak ditemukan.");
  }

  const templateKey = inferTemplateKey(existing.issuer);
  const prepared = buildPreparedLinesAndTotals({
    ...input,
    pricingMode: input.pricingMode ?? existing.pricingMode,
  }, templateKey);

  // Keep historical rows and adjustments together on metadata-only edits.

  const preserveBilling = templateKey === "parataxis" && hasLegacyBilling(existing);
  if (preserveBilling) {
    const unchanged = prepared.vatBps === existing.vatBps && prepared.pricingMode === existing.pricingMode && existing.sections.length === input.sections.length && existing.sections.every((section, index) => {
      const next = input.sections[index];
      return next.title === section.title && next.items.length === section.items.length &&
        section.items.every((item, position) => {
          const line = next.items[position];
          return line.description === item.description && (line.unit || null) === item.unit &&
            (line.quantity ?? null) === (item.quantity === null ? null : Number(item.quantity)) &&
            line.unitPrice != null && BigInt(line.unitPrice) === item.unitPrice;
        });
    });
    if (!unchanged) validationError("sections", "Rincian tagihan lama tidak dapat diubah. Legacy billing lines cannot be changed.");
  }
  const existingSnap = existing.issuedSnapshot && typeof existing.issuedSnapshot === "object"
    ? (existing.issuedSnapshot as Record<string, unknown>)
    : null;
  const baseSnapshot = existingSnap ?? buildSnapshot(existing.issuer, existing.bankAccount, input.customer, {
    logoWidth: existing.logoWidth,
    logoHeight: existing.logoHeight,
    footerWidth: existing.footerWidth,
    footerHeight: existing.footerHeight,
  });
  const nextSnapshot = {
    ...baseSnapshot,
    billTo: {
      name: input.customer.name,
      contactName: blankToNull(input.customer.contactName),
      address: blankToNull(input.customer.address),
      phone: blankToNull(input.customer.phone),
    },
  };

  return { existing, templateKey, prepared, preserveBilling, nextSnapshot };
}

export async function previewInvoice(input: InvoiceInput, invoiceId?: string) {
  const source = await prisma.$transaction(async (db) => {
    if (invoiceId) {
      const { existing, templateKey, prepared, preserveBilling, nextSnapshot } = await prepareEdit(db, invoiceId, input);
      return {
        ...existing,
        ...prepared,
        ...(preserveBilling && {
          sections: existing.sections,
          subtotal: existing.subtotal,
          discountAmount: existing.discountAmount,
          taxAmount: existing.taxAmount,
          total: existing.total,
        }),
        customerName: input.customer.name,
        customerPic: blankToNull(input.customer.contactName),
        customerAddress: blankToNull(input.customer.address),
        customerPhone: blankToNull(input.customer.phone),
        projectName: input.projectName,
        notes: templateKey === "terang" && input.notes === undefined ? existing.notes : prepared.notes,
        issuedSnapshot: nextSnapshot,
      };
    }

    const { issuer, bankAccount } = await resolveIssuerAndBank(db, input.issuerId);
    const templateKey = inferTemplateKey(issuer);
    const prepared = buildPreparedLinesAndTotals(input, templateKey);
    const number = (await nextAvailable(db, issuer, input.issueDate)).number;
    const issuedSnapshot = buildSnapshot(issuer, bankAccount, input.customer, {
      logoWidth: null,
      logoHeight: null,
      footerWidth: null,
      footerHeight: null,
    });

    return {
      ...prepared,
      issuer,
      bankAccount,
      number,
      issuedSnapshot,
      customerName: input.customer.name,
      customerPic: blankToNull(input.customer.contactName),
      customerAddress: blankToNull(input.customer.address),
      customerPhone: blankToNull(input.customer.phone),
      projectName: input.projectName,
      logoWidth: null,
      logoHeight: null,
      footerWidth: null,
      footerHeight: null,
    };
  }, { isolationLevel: "RepeatableRead" });
  return renderInvoiceDocument(prisma, source);
}

export async function updateInvoice(id: string, input: InvoiceInput, revision: number): Promise<InvoiceDto> {
  return saveInvoice(async (db, pdf) => {
    const { existing, templateKey, prepared, preserveBilling, nextSnapshot } = await prepareEdit(db, id, input);

    // PostgreSQL rechecks the predicate after waiting for a concurrent writer.
    const claim = await db.invoice.updateMany({
      where: { id, revision },
      data: { revision: { increment: 1 } },
    });
    if (!claim.count) throw new ApiError(409, "STALE_INVOICE", "Invoice sudah berubah. Invoice has changed.");
    if (!preserveBilling) {
      await db.invoiceSection.deleteMany({ where: { invoiceId: id } });
    }
    await db.invoiceSpecItem.deleteMany({ where: { invoiceId: id } });

    const updated = await db.invoice.update({
      where: { id },
      data: {
        customerName: input.customer.name,
        customerPic: blankToNull(input.customer.contactName),
        customerAddress: blankToNull(input.customer.address),
        customerPhone: blankToNull(input.customer.phone),
        issueDate: prepared.issueDate,
        dueDate: prepared.dueDate,
        projectName: input.projectName,
        projectVenue: prepared.projectVenue,
        projectEndDate: prepared.projectEndDate,
        projectDate: prepared.projectDate,
        ...(!preserveBilling && {
          pricingMode: prepared.pricingMode,
          packagePrice: prepared.packagePrice,
          subtotal: prepared.subtotal,
          discountAmount: prepared.discountAmount,
          vatBps: prepared.vatBps,
          taxAmount: prepared.taxAmount,
          total: prepared.total,
        }),
        notes: templateKey === "terang" && input.notes === undefined ? existing.notes : prepared.notes,
        issuedSnapshot: nextSnapshot as Prisma.InputJsonValue,
        sections: preserveBilling ? undefined : {
          create: prepared.sections.map((section) => ({
            order: section.order,
            title: section.title,
            sectionPrice: section.sectionPrice,
            items: { create: section.items },
          })),
        },
        specs: prepared.specs.length
          ? { create: prepared.specs }
          : undefined,
      },
      include: invoiceInclude,
    });
    return pdf.publish(db, updated);
  });
}

export async function generateLegacyPdf(id: string, revision: number) {
  return saveInvoice(async (db, pdf) => {
    // Serialize against edits and DELETE before loading nested invoice data.
    await db.$queryRaw`SELECT id FROM "Invoice" WHERE id = ${id} FOR UPDATE`;
    const record = await db.invoice.findUnique({ where: { id }, include: invoiceInclude });
    if (!record || record.status === "void") notFound("Invoice tidak ditemukan.");
    if (record.pdfKey !== null) {
      throw new ApiError(409, "PDF_ALREADY_STORED", "PDF sudah tersimpan. Muat ulang invoice.");
    }
    if (record.revision !== revision) {
      throw new ApiError(409, "STALE_INVOICE", "Invoice sudah berubah. Muat ulang invoice.");
    }
    return pdf.publish(db, record, true);
  });
}

export async function deleteInvoice(id: string): Promise<void> {
  const deleted = await invoiceTransaction(async (db) => {
    const existing = await db.invoice.findUnique({ where: { id }, select: { id: true } });
    if (!existing) notFound("Invoice tidak ditemukan.");
    // The retention trigger records the number atomically with deletion.
    return db.invoice.delete({ where: { id }, select: { pdfKey: true } });
  });
  await removeInvoicePdf(deleted.pdfKey);
}

export async function getInvoiceRecord(id: string): Promise<InvoiceRecord> {
  const record = await prisma.invoice.findUnique({ where: { id }, include: invoiceInclude });
  if (!record || record.status === "void") notFound("Invoice tidak ditemukan.");
  return record;
}

export async function getInvoice(id: string): Promise<InvoiceDto> {
  return invoiceDto(await getInvoiceRecord(id));
}

export async function listInvoices(params: URLSearchParams) {
  const issuerId = singleQueryParam(params, "issuerId")?.trim();
  const templateParam = singleQueryParam(params, "template")?.trim();
  const templateKey = templateParam ? normalizeTemplateKey(templateParam) : null;
  if (templateParam && !templateKey) {
    validationError("template", "Gunakan terang atau parataxis.");
  }
  const search = singleQueryParam(params, "q")?.trim().replace(/[\\%_]/g, "\\$&");
  const { page, limit, skip } = paginationParams(params, { defaultPage: 1, defaultLimit: 20, maxLimit: 100 });

  // Per decision A3: legacy voided invoices are hidden; draft and others remain visible.
  const andConditions: Prisma.InvoiceWhereInput[] = [
    { status: { not: "void" } },
  ];
  if (issuerId) andConditions.push({ issuerId });
  if (templateKey) {
    andConditions.push({
      issuer: templateKey === "terang"
        ? { OR: [{ templateKey: "terang" }, { docCode: "TRG" }, { name: { contains: "terang", mode: "insensitive" } }] }
        : { OR: [{ templateKey: "parataxis" }, { docCode: { in: ["PRT", "PTX", "PRX"] } }, { name: { contains: "parataxis", mode: "insensitive" } }] },
    });
  }
  if (search) {
    andConditions.push({
      OR: [
        { number: { contains: search, mode: "insensitive" } },
        { customerName: { contains: search, mode: "insensitive" } },
        { customer: { name: { contains: search, mode: "insensitive" } } },
        { projectName: { contains: search, mode: "insensitive" } },
      ],
    });
  }

  const where: Prisma.InvoiceWhereInput = { AND: andConditions };

  const [items, total] = await Promise.all([
    prisma.invoice.findMany({
      where,
      include: {
        issuer: { select: { id: true, name: true, docCode: true, templateKey: true, numberPrefix: true } },
        customer: { select: { name: true, contactName: true, address: true, phone: true } },
      },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip,
      take: limit,
    }),
    prisma.invoice.count({ where }),
  ]);

  return {
    data: items.map((item) => invoiceSummaryDto(item)),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}
