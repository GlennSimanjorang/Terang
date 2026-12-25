import { Prisma } from "@prisma/client";
import { ApiError, notFound, validationError } from "@/lib/server/api";
import { prisma } from "@/lib/server/db";
import {
  dateToIso,
  formatInvoiceNumber,
  invoiceTotals,
  isoToDate,
  lineAmount,
  moneyToNumber,
  sequenceFromNumber,
  todayIso,
} from "@/lib/server/invoice-math";
import { buildInvoicePdfModel, type InvoicePdfModel } from "@/lib/server/invoice-pdf-model";
import type { InvoiceInput } from "@/lib/server/invoice-schemas";
import {
  inferTemplateKey,
  normalizeTemplateKey,
  TEMPLATE_THEME,
  templateNumberStyle,
  templateSequenceYear,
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
  projectDate: string | null;
  subtotal: number;
  discountAmount: number;
  total: number;
  logoWidth: number | null;
  logoHeight: number | null;
  footerWidth: number | null;
  footerHeight: number | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  issuer: { id: string; name: string; docCode: string; templateKey: InvoiceTemplateKey };
  customer: {
    name: string;
    contactName: string | null;
    address: string | null;
    phone: string | null;
  };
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
    issuer: { select: { id: true; name: true; docCode: true; templateKey: true } };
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
    projectDate: record.projectDate ? dateToIso(record.projectDate) : null,
    subtotal: moneyToNumber(record.subtotal),
    discountAmount: moneyToNumber(record.discountAmount),
    total: moneyToNumber(record.total),
    logoWidth: record.logoWidth,
    logoHeight: record.logoHeight,
    footerWidth: record.footerWidth,
    footerHeight: record.footerHeight,
    notes: record.notes,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
    issuer: {
      id: record.issuer.id,
      name: record.issuer.name,
      docCode: record.issuer.docCode,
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
    issuer: {
      ...summary.issuer,
      numberPrefix: record.issuer.numberPrefix,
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
  const dueDate = input.dueDate || null;
  if (dueDate && dueDate < input.issueDate) {
    validationError("dueDate", "Tanggal jatuh tempo tidak boleh sebelum tanggal invoice.");
  }

  const allAmounts: number[] = [];
  const preparedSections = input.sections.map((section, sectionIndex) => ({
    order: (sectionIndex + 1) * 10,
    title: section.title,
    items: section.items.map((item, itemIndex) => {
      const quantity = item.quantity ?? null;
      const freq = item.freq ?? null;
      let amount: number;
      try {
        amount = lineAmount(quantity, item.unitPrice, freq ?? 1);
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
        freq,
        freqUnit: blankToNull(item.freqUnit),
        unitPrice: BigInt(item.unitPrice),
        amount: BigInt(amount),
      };
    }),
  }));

  const discountAmount = templateKey === "terang" ? 0 : (input.discountAmount ?? 0);
  let totals: { subtotal: number; total: number };
  try {
    // PPN is completely removed: always 0 tax for saved invoices.
    totals = invoiceTotals(allAmounts, discountAmount, 0);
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
    projectDate: input.projectDate ? isoToDate(input.projectDate) : null,
    notes: blankToNull(input.notes),
    subtotal: BigInt(totals.subtotal),
    discountAmount: BigInt(discountAmount),
    taxAmount: BigInt(0),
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
      tagline: issuer.tagline,
      website: issuer.website,
      contactName: issuer.contactName,
      contactPhone: issuer.contactPhone,
      contactEmail: issuer.contactEmail,
      signatoryName: issuer.signatoryName,
      signatoryCity: issuer.signatoryCity,
      docCode: issuer.docCode,
      accentColor: templateKey === "terang" ? theme.accentColor : issuer.accentColor,
      paperColor: templateKey === "terang" ? theme.paperColor : issuer.paperColor,
      logoWidth: sizes.logoWidth ?? issuer.logoWidth,
      logoHeight: sizes.logoHeight ?? issuer.logoHeight,
      footerWidth: sizes.footerWidth ?? issuer.footerWidth,
      footerHeight: sizes.footerHeight ?? issuer.footerHeight,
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

async function allocateInvoiceNumber(
  db: Prisma.TransactionClient,
  issuer: InvoiceRecord["issuer"],
  issueDateIso: string,
  requestedNumber: string | null | undefined,
): Promise<{ number: string; numberIsCustom: boolean }> {
  const templateKey = inferTemplateKey(issuer);
  const style = templateNumberStyle(templateKey);
  const seqYear = templateSequenceYear(templateKey, issueDateIso);
  const prefix = issuer.numberPrefix || TEMPLATE_THEME[templateKey].defaultPrefix;

  await db.$executeRaw`
    INSERT INTO "InvoiceSequence" ("issuerId", "year", "lastNumber")
    VALUES (${issuer.id}, ${seqYear}, 0)
    ON CONFLICT ("issuerId", "year") DO NOTHING
  `;
  const seqRows = await db.$queryRaw<Array<{ lastNumber: number }>>`
    SELECT "lastNumber" FROM "InvoiceSequence"
    WHERE "issuerId" = ${issuer.id} AND "year" = ${seqYear}
    FOR UPDATE
  `;
  const lastNumber = seqRows[0].lastNumber;

  const trimmed = requestedNumber?.trim() || "";
  let number: string;
  let numberIsCustom: boolean;
  let nextLastNumber = lastNumber;

  if (!trimmed) {
    let candidate = lastNumber + 1;
    while (true) {
      const candidateNumber = formatInvoiceNumber(prefix, seqYear, candidate, style);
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
    number = trimmed;
    const taken = await db.invoice.findFirst({
      where: { issuerId: issuer.id, number },
      select: { id: true },
    });
    if (taken) {
      throw new ApiError(409, "NUMBER_EXISTS", "Nomor invoice sudah digunakan.");
    }
    numberIsCustom = true;
    const parsedSeq = sequenceFromNumber(number, prefix, seqYear, style);
    if (parsedSeq !== null && parsedSeq > lastNumber) {
      nextLastNumber = parsedSeq;
    }
  }

  if (nextLastNumber !== lastNumber) {
    await db.invoiceSequence.update({
      where: { issuerId_year: { issuerId: issuer.id, year: seqYear } },
      data: { lastNumber: nextLastNumber },
    });
  }

  return { number, numberIsCustom };
}

export async function createInvoice(input: InvoiceInput, userId: string): Promise<InvoiceDto> {
  const record = await invoiceTransaction(async (db) => {
    const { issuer, bankAccount } = await resolveIssuerAndBank(db, input.issuerId);
    const templateKey = inferTemplateKey(issuer);
    const prepared = buildPreparedLinesAndTotals(input, templateKey);
    const { number, numberIsCustom } = await allocateInvoiceNumber(
      db,
      issuer,
      input.issueDate,
      input.number,
    );
    const issuedSnapshot = buildSnapshot(issuer, bankAccount, input.customer, {
      logoWidth: input.logoWidth ?? null,
      logoHeight: input.logoHeight ?? null,
      footerWidth: input.footerWidth ?? null,
      footerHeight: input.footerHeight ?? null,
    });

    try {
      return await db.invoice.create({
        data: {
          issuerId: issuer.id,
          bankAccountId: bankAccount.id,
          customerId: null,
          customerName: input.customer.name,
          customerPic: blankToNull(input.customer.contactName),
          customerAddress: blankToNull(input.customer.address),
          customerPhone: blankToNull(input.customer.phone),
          number,
          numberIsCustom,
          status: "issued",
          issuedAt: new Date(),
          issuedSnapshot,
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
          specs: prepared.specs.length
            ? { create: prepared.specs }
            : undefined,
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

export async function updateInvoice(id: string, input: InvoiceInput): Promise<InvoiceDto> {
  const record = await invoiceTransaction(async (db) => {
    const existing = await db.invoice.findUnique({
      where: { id },
      include: {
        issuer: { include: { bankAccounts: true } },
        bankAccount: true,
      },
    });
    if (!existing) notFound("Invoice tidak ditemukan.");
    if (existing.status === "void") {
      throw new ApiError(404, "NOT_FOUND", "Invoice tidak ditemukan.");
    }

    const templateKey = inferTemplateKey(existing.issuer);
    const prepared = buildPreparedLinesAndTotals(input, templateKey);

    // Edit preserves existing issuer & payment snapshot from when the invoice was created,
    // and never changes the invoice number.
    const existingSnap = existing.issuedSnapshot && typeof existing.issuedSnapshot === "object"
      ? (existing.issuedSnapshot as Record<string, unknown>)
      : null;
    const baseSnapshot = existingSnap ?? buildSnapshot(existing.issuer, existing.bankAccount, input.customer, {
      logoWidth: input.logoWidth ?? existing.logoWidth,
      logoHeight: input.logoHeight ?? existing.logoHeight,
      footerWidth: input.footerWidth ?? existing.footerWidth,
      footerHeight: input.footerHeight ?? existing.footerHeight,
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

    await db.invoiceSection.deleteMany({ where: { invoiceId: id } });
    await db.invoiceSpecItem.deleteMany({ where: { invoiceId: id } });

    return db.invoice.update({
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
        issuedSnapshot: nextSnapshot as Prisma.InputJsonValue,
        sections: {
          create: prepared.sections.map((section) => ({
            order: section.order,
            title: section.title,
            items: { create: section.items },
          })),
        },
        specs: prepared.specs.length
          ? { create: prepared.specs }
          : undefined,
      },
      include: invoiceInclude,
    });
  });
  return invoiceDto(record);
}

export async function deleteInvoice(id: string): Promise<void> {
  await invoiceTransaction(async (db) => {
    const existing = await db.invoice.findUnique({ where: { id }, select: { id: true } });
    if (!existing) notFound("Invoice tidak ditemukan.");
    // Deleting an invoice intentionally does NOT decrement InvoiceSequence,
    // so deleted invoice numbers are never reused automatically.
    await db.invoice.delete({ where: { id } });
  });
}

export async function getInvoiceRecord(id: string): Promise<InvoiceRecord> {
  const record = await prisma.invoice.findUnique({ where: { id }, include: invoiceInclude });
  if (!record || record.status === "void") notFound("Invoice tidak ditemukan.");
  return record;
}

export async function getInvoice(id: string): Promise<InvoiceDto> {
  return invoiceDto(await getInvoiceRecord(id));
}

export async function getNextInvoiceNumberPreview(issuerId: string, issueDateIso: string = todayIso()): Promise<string> {
  const issuer = await prisma.issuer.findUnique({
    where: { id: issuerId },
    select: { id: true, name: true, docCode: true, templateKey: true, numberPrefix: true },
  });
  if (!issuer) notFound("Template penerbit tidak ditemukan.");
  const templateKey = inferTemplateKey(issuer);
  const style = templateNumberStyle(templateKey);
  const seqYear = templateSequenceYear(templateKey, issueDateIso);
  const prefix = issuer.numberPrefix || TEMPLATE_THEME[templateKey].defaultPrefix;
  const seq = await prisma.invoiceSequence.findUnique({
    where: { issuerId_year: { issuerId: issuer.id, year: seqYear } },
  });
  let candidate = (seq?.lastNumber ?? 0) + 1;
  while (true) {
    const number = formatInvoiceNumber(prefix, seqYear, candidate, style);
    const taken = await prisma.invoice.findFirst({
      where: { issuerId: issuer.id, number },
      select: { id: true },
    });
    if (!taken) return number;
    candidate += 1;
  }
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
        issuer: { select: { id: true, name: true, docCode: true, templateKey: true } },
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
