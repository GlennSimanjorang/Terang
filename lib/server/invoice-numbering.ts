import type { Issuer, Prisma } from "@prisma/client";
import type { z } from "zod";
import { ApiError, notFound, validationError } from "@/lib/server/api";
import { prisma } from "@/lib/server/db";
import type { sequenceUpdateSchema } from "@/lib/server/invoice-masters";
import { formatInvoiceNumber, todayIso } from "@/lib/server/invoice-math";
import { inferTemplateKey, templateNumberStyle, templateSequenceYear } from "@/lib/server/invoice-templates";

type Db = Prisma.TransactionClient;
type NumberingIssuer = Pick<Issuer, "id" | "numberPrefix" | "templateKey" | "docCode" | "name">;

// Prefix is shared across years. Always lock this parent before reading the
// prefix or accessing a counter for a write, even when the counter is absent.
export async function lockNumbering(db: Db, id: string) {
  await db.$queryRaw`SELECT id FROM "Issuer" WHERE id = ${id} FOR UPDATE`;
}

async function isUsed(db: Db, issuerId: string, number: string) {
  // One snapshot across the live-to-retired transition. Raw SQL also works
  // with the pre-migration generated client during rollout.
  const rows = await db.$queryRaw<{ taken: boolean }[]>`
    SELECT EXISTS (
      SELECT 1 FROM "Invoice" WHERE "issuerId" = ${issuerId} AND "number" = ${number}
      UNION ALL
      SELECT 1 FROM "RetiredInvoiceNumber" WHERE "issuerId" = ${issuerId} AND "number" = ${number}
    ) AS taken`;
  return rows[0].taken;
}

async function readCounter(db: Db, issuerId: string, year: number) {
  const row = await db.invoiceSequence.findUnique({ where: { issuerId_year: { issuerId, year } } });
  return row?.lastNumber ?? 0;
}

export async function nextAvailable(db: Db, issuer: NumberingIssuer, date: string) {
  const key = inferTemplateKey(issuer);
  const year = templateSequenceYear(key, date);
  const lastNumber = await readCounter(db, issuer.id, year);
  for (let nextNumber = lastNumber + 1; nextNumber <= 2_147_483_647; nextNumber++) {
    const number = formatInvoiceNumber(issuer.numberPrefix, year, nextNumber, templateNumberStyle(key));
    if (!(await isUsed(db, issuer.id, number))) {
      return { year, lastNumber, nextNumber, number, numberPrefix: issuer.numberPrefix };
    }
  }
  throw new ApiError(409, "SEQUENCE_EXHAUSTED", "Urutan nomor invoice habis.");
}

export function getNextInvoiceNumberPreview(issuerId: string, date = todayIso()) {
  return prisma.$transaction(async (db) => {
    const issuer = await db.issuer.findUnique({ where: { id: issuerId } });
    if (!issuer || issuer.isArchived) notFound("Template penerbit tidak ditemukan.");
    return nextAvailable(db, issuer, date);
  }, { isolationLevel: "RepeatableRead" });
}

async function setCounter(db: Db, issuerId: string, year: number, lastNumber: number) {
  return db.invoiceSequence.upsert({
    where: { issuerId_year: { issuerId, year } },
    create: { issuerId, year, lastNumber },
    update: { lastNumber },
  });
}

// Caller holds the issuer lock through creation and commit. Any downstream
// failure rolls back this advance in the same transaction.
export async function allocateInvoiceNumber(db: Db, issuer: NumberingIssuer, date: string) {
  const candidate = await nextAvailable(db, issuer, date);
  await setCounter(db, issuer.id, candidate.year, candidate.nextNumber);
  return candidate.number;
}

export async function changeNumbering(db: Db, id: string, input: z.infer<typeof sequenceUpdateSchema>) {
  await lockNumbering(db, id);
  const issuer = await db.issuer.findUnique({ where: { id } });
  if (!issuer || issuer.isArchived) notFound("Template penerbit tidak ditemukan.");
  const { year, nextNumber, numberPrefix } = input;
  const key = inferTemplateKey(issuer);
  if (key === "terang" ? year !== 0 : year < 100) {
    validationError("year", "Tahun tidak sesuai dengan template.");
  }
  const lastNumber = await readCounter(db, id, year);
  if (issuer.numberPrefix !== input.expectedPrefix || lastNumber !== input.expectedLastNumber) {
    throw new ApiError(409, "SEQUENCE_CHANGED", "Penomoran sudah berubah. Muat ulang pengaturan.");
  }
  if (nextNumber <= lastNumber) validationError("nextNumber", "Nomor urut tidak boleh mundur.");
  const number = formatInvoiceNumber(numberPrefix, year, nextNumber, templateNumberStyle(key));
  if (await isUsed(db, id, number)) {
    throw new ApiError(409, "NUMBER_EXISTS", "Nomor sudah pernah digunakan. Pilih nomor berikutnya.");
  }
  if (numberPrefix !== issuer.numberPrefix) {
    await db.issuer.update({ where: { id }, data: { numberPrefix } });
  }
  return setCounter(db, id, year, nextNumber - 1);
}
