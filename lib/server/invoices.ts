import { Prisma } from "@prisma/client";
import { ApiError, notFound, validationError } from "@/lib/server/api";
import { prisma } from "@/lib/server/db";
import {
  addDays,
  dateToIso,
  formatInvoiceNumber,
  invoiceTotals,
  isoToDate,
  isOverdue,
  lineAmount,
  moneyToNumber,
  sequenceFromNumber,
  todayIso,
  type InvoiceStatus,
} from "@/lib/server/invoice-math";
import type { InvoiceInput, IssueInput } from "@/lib/server/invoice-schemas";
import { buildInvoicePdfModel, type InvoicePdfModel } from "@/lib/server/invoice-pdf-model";
import { paginationParams, singleQueryParam } from "@/lib/server/query";

export const invoiceInclude = {
  issuer: true,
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
} satisfies Prisma.InvoiceInclude;

export type InvoiceRecord = Prisma.InvoiceGetPayload<{ include: typeof invoiceInclude }>;

export type InvoiceSummaryDto = {
  id: string;
  number: string | null;
  numberIsCustom: boolean;
  status: InvoiceStatus;
  issuerId: string;
  customerId: string;
  bankAccountId: string;
  issueDate: string;
  dueDate: string;
  projectName: string;
  projectVenue: string | null;
  projectDate: string | null;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  total: number;
  logoWidth: number | null;
  logoHeight: number | null;
  footerWidth: number | null;
  footerHeight: number | null;
  notes: string | null;
  overdue: boolean;
  issuedAt: string | null;
  paidAt: string | null;
  voidedAt: string | null;
  voidReason: string | null;
  createdAt: string;
  updatedAt: string;
  issuer: { id: string; name: string; docCode: string };
  customer: { id: string; name: string };
};

export type InvoiceDto = InvoiceSummaryDto & {
  issuer: InvoiceSummaryDto["issuer"] & {
    numberPrefix: string;
    logoMediaId: string | null;
    signatureMediaId: string | null;
    footerMediaId: string | null;
  };
  preview: InvoicePdfModel;
  sections: Array<{
    id: string;
    order: number;
    title: string;
    items: Array<{
      id: string;
      order: number;
      description: string;
      quantity: number | null;
      unit: string | null;
      unitPrice: number;
      amount: number;
    }>;
  }>;
};

type SummaryRecord = Prisma.InvoiceGetPayload<{
  include: {
    issuer: { select: { id: true; name: true; docCode: true } };
    customer: { select: { id: true; name: true } };
  };
}>;

const blankToNull = (value: string | null | undefined) => (!value ? null : value);

export function invoiceSummaryDto(record: SummaryRecord, today: string = todayIso()): InvoiceSummaryDto {
  const issueDate = dateToIso(record.issueDate);
  const dueDate = dateToIso(record.dueDate);
  const status = record.status as InvoiceStatus;
  return {
    id: record.id,
    number: record.number,
    numberIsCustom: record.numberIsCustom,
    status,
    issuerId: record.issuerId,
    customerId: record.customerId,
    bankAccountId: record.bankAccountId,
    issueDate,
    dueDate,
    projectName: record.projectName,
    projectVenue: record.projectVenue,
    projectDate: record.projectDate ? dateToIso(record.projectDate) : null,
    subtotal: moneyToNumber(record.subtotal),
    discountAmount: moneyToNumber(record.discountAmount),
    taxAmount: moneyToNumber(record.taxAmount),
    total: moneyToNumber(record.total),
    logoWidth: record.logoWidth,
    logoHeight: record.logoHeight,
    footerWidth: record.footerWidth,
    footerHeight: record.footerHeight,
    notes: record.notes,
    overdue: isOverdue(status, dueDate, today),
    issuedAt: record.issuedAt ? record.issuedAt.toISOString() : null,
    paidAt: record.paidAt ? dateToIso(record.paidAt) : null,
    voidedAt: record.voidedAt ? record.voidedAt.toISOString() : null,
    voidReason: record.voidReason,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
    issuer: {
      id: record.issuer.id,
      name: record.issuer.name,
      docCode: record.issuer.docCode,
    },
    customer: {
      id: record.customer.id,
      name: record.customer.name,
    },
  };
}

export function invoiceDto(record: InvoiceRecord, today: string = todayIso()): InvoiceDto {
  const summary = invoiceSummaryDto(record, today);
  return {
    ...summary,
    issuer: {
      ...summary.issuer,
      numberPrefix: record.issuer.numberPrefix,
      // Media ids travel with the detail payload so the CMS preview never
      // renders without a logo/signature that the PDF actually uses.
      logoMediaId: record.issuer.logoMediaId,
      signatureMediaId: record.issuer.signatureMediaId,
      footerMediaId: record.issuer.footerMediaId,
    },
    preview: buildInvoicePdfModel(record),
    sections: record.sections.map((section) => ({
      id: section.id,
      order: section.order,
      title: section.title,
      items: section.items.map((item) => ({
        id: item.id,
        order: item.order,
        description: item.description,
        quantity: item.quantity !== null ? Number(item.quantity) : null,
        unit: item.unit,
        unitPrice: moneyToNumber(item.unitPrice),
        amount: moneyToNumber(item.amount),
      })),
    })),
  };
}

export async function invoiceTransaction<Result>(run: (db: Prisma.TransactionClient) => Promise<Result>) {
  try {
    return await prisma.$transaction(run, { isolationLevel: "ReadCommitted" });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError &&
      (error.code === "P2034" || (error.code === "P2010" && ["40001", "40P01", "55P03"].includes(String(error.meta?.code))))) {
      throw new ApiError(409, "CONFLICT", "Invoice sedang diperbarui. Muat ulang dan coba lagi.");
    }
    throw error;
  }
}

async function prepareInvoiceWrite(db: Prisma.TransactionClient, input: InvoiceInput) {
  const [issuer, customer, bankAccount] = await Promise.all([
    db.issuer.findUnique({ where: { id: input.issuerId } }),
    db.customer.findUnique({ where: { id: input.customerId } }),
    db.bankAccount.findUnique({ where: { id: input.bankAccountId } }),
  ]);

  if (!issuer || issuer.isArchived) {
    validationError("issuerId", "Penerbit tidak ditemukan atau sudah diarsipkan.");
  }
  if (!customer || customer.isArchived) {
    validationError("customerId", "Pelanggan tidak ditemukan atau sudah diarsipkan.");
  }
  if (!bankAccount || bankAccount.isArchived) {
    validationError("bankAccountId", "Rekening bank tidak ditemukan atau sudah diarsipkan.");
  }
  if (bankAccount.issuerId !== issuer.id) {
    validationError("bankAccountId", "Rekening bank bukan milik penerbit yang dipilih.");
  }

  const dueDate = input.dueDate ? input.dueDate : addDays(input.issueDate, issuer.defaultTermsDays);
  if (dueDate < input.issueDate) {
    validationError("dueDate", "Tanggal jatuh tempo tidak boleh sebelum tanggal terbit.");
  }

  const allAmounts: number[] = [];
  const preparedSections = input.sections.map((section, sectionIndex) => ({
    order: (sectionIndex + 1) * 10,
    title: section.title,
    items: section.items.map((item, itemIndex) => {
      const quantity = item.quantity ?? null;
      let amount: number;
      try {
        amount = lineAmount(quantity, item.unitPrice);
      } catch (error) {
        validationError(
          `sections.${sectionIndex}.items.${itemIndex}.unitPrice`,
          error instanceof Error ? error.message : "Nominal item tidak valid.",
        );
      }
      allAmounts.push(amount);
      return {
        order: (itemIndex + 1) * 10,
        description: item.description,
        quantity,
        unit: blankToNull(item.unit),
        unitPrice: BigInt(item.unitPrice),
        amount: BigInt(amount),
      };
    }),
  }));

  let totals: { subtotal: number; total: number };
  try {
    totals = invoiceTotals(allAmounts, input.discountAmount, input.taxAmount);
  } catch (error) {
    validationError(
      "discountAmount",
      error instanceof Error ? error.message : "Total invoice tidak valid.",
    );
  }

  return {
    issueDate: isoToDate(input.issueDate),
    dueDate: isoToDate(dueDate),
    projectVenue: blankToNull(input.projectVenue),
    projectDate: input.projectDate ? isoToDate(input.projectDate) : null,
    notes: blankToNull(input.notes),
    subtotal: BigInt(totals.subtotal),
    discountAmount: BigInt(input.discountAmount),
    taxAmount: BigInt(input.taxAmount),
    total: BigInt(totals.total),
    sections: preparedSections,
  };
}

export async function createDraftInvoice(input: InvoiceInput, userId: string): Promise<InvoiceDto> {
  const record = await invoiceTransaction(async (db) => {
    const prepared = await prepareInvoiceWrite(db, input);
    return db.invoice.create({
      data: {
        issuerId: input.issuerId,
        customerId: input.customerId,
        bankAccountId: input.bankAccountId,
        issueDate: prepared.issueDate,
        dueDate: prepared.dueDate,
        projectName: input.projectName,
        projectVenue: prepared.projectVenue,
        projectDate: prepared.projectDate,
        subtotal: prepared.subtotal,
        discountAmount: prepared.discountAmount,
        taxAmount: prepared.taxAmount,
        total: prepared.total,
        logoWidth: input.logoWidth ?? null,
        logoHeight: input.logoHeight ?? null,
        footerWidth: input.footerWidth ?? null,
        footerHeight: input.footerHeight ?? null,
        notes: prepared.notes,
        createdById: userId,
        sections: {
          create: prepared.sections.map((section) => ({
            order: section.order,
            title: section.title,
            items: { create: section.items },
          })),
        },
      },
      include: invoiceInclude,
    });
  });
  return invoiceDto(record);
}

export async function updateDraftInvoice(id: string, input: InvoiceInput): Promise<InvoiceDto> {
  const record = await invoiceTransaction(async (db) => {
    const existing = await db.invoice.findUnique({ where: { id }, select: { id: true, status: true } });
    if (!existing) notFound("Invoice tidak ditemukan.");
    if (existing.status !== "draft") {
      throw new ApiError(409, "INVOICE_NOT_DRAFT", "Hanya invoice berstatus draf yang dapat diubah.");
    }
    const prepared = await prepareInvoiceWrite(db, input);
    await db.invoiceSection.deleteMany({ where: { invoiceId: id } });
    return db.invoice.update({
      where: { id },
      data: {
        issuerId: input.issuerId,
        customerId: input.customerId,
        bankAccountId: input.bankAccountId,
        issueDate: prepared.issueDate,
        dueDate: prepared.dueDate,
        projectName: input.projectName,
        projectVenue: prepared.projectVenue,
        projectDate: prepared.projectDate,
        subtotal: prepared.subtotal,
        discountAmount: prepared.discountAmount,
        taxAmount: prepared.taxAmount,
        total: prepared.total,
        logoWidth: input.logoWidth ?? null,
        logoHeight: input.logoHeight ?? null,
        footerWidth: input.footerWidth ?? null,
        footerHeight: input.footerHeight ?? null,
        notes: prepared.notes,
        sections: {
          create: prepared.sections.map((section) => ({
            order: section.order,
            title: section.title,
            items: { create: section.items },
          })),
        },
      },
      include: invoiceInclude,
    });
  });
  return invoiceDto(record);
}

export async function deleteDraftInvoice(id: string): Promise<void> {
  await invoiceTransaction(async (db) => {
    const existing = await db.invoice.findUnique({ where: { id }, select: { id: true, status: true } });
    if (!existing) notFound("Invoice tidak ditemukan.");
    if (existing.status !== "draft") {
      throw new ApiError(409, "INVOICE_NOT_DRAFT", "Hanya invoice berstatus draf yang dapat dihapus.");
    }
    await db.invoice.delete({ where: { id } });
  });
}

export async function getInvoiceRecord(id: string): Promise<InvoiceRecord> {
  const record = await prisma.invoice.findUnique({ where: { id }, include: invoiceInclude });
  if (!record) notFound("Invoice tidak ditemukan.");
  return record;
}

export async function getInvoice(id: string): Promise<InvoiceDto> {
  return invoiceDto(await getInvoiceRecord(id));
}

export async function listInvoices(params: URLSearchParams) {
  const status = singleQueryParam(params, "status");
  if (status !== undefined && status !== "draft" && status !== "issued" && status !== "paid" && status !== "void") {
    validationError("status", "Status invoice tidak valid.");
  }
  const issuerId = singleQueryParam(params, "issuerId")?.trim();
  const customerId = singleQueryParam(params, "customerId")?.trim();
  const overdue = singleQueryParam(params, "overdue");
  if (overdue !== undefined && overdue !== "true" && overdue !== "false") {
    validationError("overdue", "Gunakan true atau false.");
  }
  const search = singleQueryParam(params, "q")?.trim().replace(/[\\%_]/g, "\\$&");
  const { page, limit, skip } = paginationParams(params, { defaultPage: 1, defaultLimit: 20, maxLimit: 100 });
  const today = todayIso();

  const andConditions: Prisma.InvoiceWhereInput[] = [];
  if (status) andConditions.push({ status });
  if (issuerId) andConditions.push({ issuerId });
  if (customerId) andConditions.push({ customerId });
  if (overdue === "true") {
    andConditions.push({ status: "issued", dueDate: { lt: isoToDate(today) } });
  }
  if (search) {
    andConditions.push({
      OR: [
        { number: { contains: search, mode: "insensitive" } },
        { projectName: { contains: search, mode: "insensitive" } },
        { customer: { name: { contains: search, mode: "insensitive" } } },
      ],
    });
  }

  const where: Prisma.InvoiceWhereInput = andConditions.length ? { AND: andConditions } : {};

  const [items, total, unpaidAgg, overdueAgg] = await Promise.all([
    prisma.invoice.findMany({
      where,
      include: {
        issuer: { select: { id: true, name: true, docCode: true } },
        customer: { select: { id: true, name: true } },
      },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip,
      take: limit,
    }),
    prisma.invoice.count({ where }),
    prisma.invoice.aggregate({
      where: { status: "issued" },
      _sum: { total: true },
    }),
    prisma.invoice.aggregate({
      where: { status: "issued", dueDate: { lt: isoToDate(today) } },
      _sum: { total: true },
    }),
  ]);

  return {
    data: items.map((item) => invoiceSummaryDto(item, today)),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
    summary: {
      unpaidTotal: moneyToNumber(unpaidAgg._sum.total ?? BigInt(0)),
      overdueTotal: moneyToNumber(overdueAgg._sum.total ?? BigInt(0)),
    },
  };
}

// Keep unused imports from being flagged before Task 6 wires issueInvoice.
export async function issueInvoice(id: string, input: IssueInput): Promise<InvoiceDto> {
  const record = await invoiceTransaction(async (db) => {
    const locked = await db.$queryRaw<Array<{ id: string; status: string; issueDate: Date }>>`
      SELECT "id", "status"::text, "issueDate" FROM "Invoice" WHERE "id" = ${id} FOR UPDATE
    `;
    if (!locked.length) notFound("Invoice tidak ditemukan.");
    if (locked[0].status !== "draft") {
      throw new ApiError(409, "INVALID_STATUS_TRANSITION", "Hanya invoice berstatus draf yang dapat diterbitkan.");
    }

    const current = await db.invoice.findUniqueOrThrow({
      where: { id },
      select: { issuerId: true, customerId: true, bankAccountId: true, issueDate: true, logoWidth: true, logoHeight: true, footerWidth: true, footerHeight: true },
    });

    const [issuer, customer, bankAccount] = await Promise.all([
      db.issuer.findUnique({ where: { id: current.issuerId } }),
      db.customer.findUnique({ where: { id: current.customerId } }),
      db.bankAccount.findUnique({ where: { id: current.bankAccountId } }),
    ]);

    if (!issuer || issuer.isArchived) {
      validationError("issuerId", "Penerbit tidak ditemukan atau sudah diarsipkan.");
    }
    if (!customer || customer.isArchived) {
      validationError("customerId", "Pelanggan tidak ditemukan atau sudah diarsipkan.");
    }
    if (!bankAccount || bankAccount.isArchived) {
      validationError("bankAccountId", "Rekening bank tidak ditemukan atau sudah diarsipkan.");
    }
    if (bankAccount.issuerId !== issuer.id) {
      validationError("bankAccountId", "Rekening bank bukan milik penerbit yang dipilih.");
    }

    const year = Number(dateToIso(current.issueDate).slice(0, 4));
    await db.$executeRaw`
      INSERT INTO "InvoiceSequence" ("issuerId", "year", "lastNumber")
      VALUES (${issuer.id}, ${year}, 0)
      ON CONFLICT ("issuerId", "year") DO NOTHING
    `;
    const seqRows = await db.$queryRaw<Array<{ lastNumber: number }>>`
      SELECT "lastNumber" FROM "InvoiceSequence"
      WHERE "issuerId" = ${issuer.id} AND "year" = ${year}
      FOR UPDATE
    `;
    const lastNumber = seqRows[0].lastNumber;

    let number: string;
    let numberIsCustom: boolean;
    let nextLastNumber = lastNumber;

    if (input.numberMode === "auto") {
      let candidate = lastNumber + 1;
      while (true) {
        const candidateNumber = formatInvoiceNumber(issuer.numberPrefix, year, candidate);
        const taken = await db.invoice.findFirst({
          where: { issuerId: issuer.id, number: candidateNumber },
          select: { id: true },
        });
        if (!taken) {
          number = candidateNumber;
          nextLastNumber = candidate;
          break;
        }
        candidate += 1;
      }
      numberIsCustom = false;
    } else {
      number = input.number;
      const taken = await db.invoice.findFirst({
        where: { issuerId: issuer.id, number },
        select: { id: true },
      });
      if (taken) {
        throw new ApiError(409, "NUMBER_EXISTS", "Nomor invoice sudah digunakan.");
      }
      numberIsCustom = true;
      const parsedSeq = sequenceFromNumber(number, issuer.numberPrefix, year);
      if (parsedSeq !== null && parsedSeq > lastNumber) {
        nextLastNumber = parsedSeq;
      }
    }

    if (nextLastNumber !== lastNumber) {
      await db.invoiceSequence.update({
        where: { issuerId_year: { issuerId: issuer.id, year } },
        data: { lastNumber: nextLastNumber },
      });
    }

    const issuedSnapshot = {
      issuer: {
        name: issuer.name,
        tagline: issuer.tagline,
        website: issuer.website,
        contactPhone: issuer.contactPhone,
        docCode: issuer.docCode,
        accentColor: issuer.accentColor,
        paperColor: issuer.paperColor,
        logoWidth: current.logoWidth ?? issuer.logoWidth,
        logoHeight: current.logoHeight ?? issuer.logoHeight,
        footerWidth: current.footerWidth ?? issuer.footerWidth,
        footerHeight: current.footerHeight ?? issuer.footerHeight,
      },
      billTo: {
        name: customer.name,
        address: customer.address,
        contactName: customer.contactName,
        email: customer.email,
        phone: customer.phone,
        taxId: customer.taxId,
      },
      payment: {
        bankName: bankAccount.bankName,
        accountNumber: bankAccount.accountNumber,
        accountName: bankAccount.accountName,
      },
    };

    try {
      return await db.invoice.update({
        where: { id },
        data: {
          status: "issued",
          number,
          numberIsCustom,
          issuedAt: new Date(),
          issuedSnapshot,
        },
        include: invoiceInclude,
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ApiError(409, "NUMBER_EXISTS", "Nomor invoice sudah digunakan.");
      }
      throw error;
    }
  });
  return invoiceDto(record);
}

export async function markInvoicePaid(id: string, paidAt?: string | null): Promise<InvoiceDto> {
  const record = await invoiceTransaction(async (db) => {
    const locked = await db.$queryRaw<Array<{ id: string; status: string }>>`
      SELECT "id", "status"::text FROM "Invoice" WHERE "id" = ${id} FOR UPDATE
    `;
    if (!locked.length) notFound("Invoice tidak ditemukan.");
    if (locked[0].status !== "issued") {
      throw new ApiError(409, "INVALID_STATUS_TRANSITION", "Hanya invoice berstatus terbit yang dapat ditandai lunas.");
    }
    return db.invoice.update({
      where: { id },
      data: {
        status: "paid",
        paidAt: isoToDate(paidAt ? paidAt : todayIso()),
      },
      include: invoiceInclude,
    });
  });
  return invoiceDto(record);
}

export async function voidInvoice(id: string, reason: string): Promise<InvoiceDto> {
  const record = await invoiceTransaction(async (db) => {
    const locked = await db.$queryRaw<Array<{ id: string; status: string }>>`
      SELECT "id", "status"::text FROM "Invoice" WHERE "id" = ${id} FOR UPDATE
    `;
    if (!locked.length) notFound("Invoice tidak ditemukan.");
    if (locked[0].status !== "issued" && locked[0].status !== "paid") {
      throw new ApiError(409, "INVALID_STATUS_TRANSITION", "Hanya invoice berstatus terbit atau lunas yang dapat dibatalkan.");
    }
    return db.invoice.update({
      where: { id },
      data: {
        status: "void",
        voidedAt: new Date(),
        voidReason: reason,
      },
      include: invoiceInclude,
    });
  });
  return invoiceDto(record);
}
