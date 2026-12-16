import type { Prisma } from "@prisma/client";
import { ok, parseJson, validate, validationError, withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { prisma } from "@/lib/server/db";
import { bankAccountCreateSchema, bankAccountDto } from "@/lib/server/invoice-masters";
import { singleQueryParam } from "@/lib/server/query";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withApi(async (request: Request) => {
  await requireRole(request, ["admin"]);
  const params = new URL(request.url).searchParams;
  const issuerId = singleQueryParam(params, "issuerId")?.trim();
  const flag = singleQueryParam(params, "includeArchived");
  if (flag !== undefined && flag !== "true" && flag !== "false") {
    validationError("includeArchived", "Gunakan true atau false.");
  }
  const where: Prisma.BankAccountWhereInput = {
    ...(issuerId ? { issuerId } : {}),
    ...(flag === "true" ? {} : { isArchived: false }),
  };
  const rows = await prisma.bankAccount.findMany({
    where,
    orderBy: [{ isDefault: "desc" }, { bankName: "asc" }, { id: "asc" }],
  });
  return ok(rows.map(bankAccountDto));
});

export const POST = withApi(async (request: Request) => {
  await requireRole(request, ["admin"]);
  const body = validate(bankAccountCreateSchema, await parseJson(request));
  const row = await prisma.$transaction(async (db) => {
    const issuer = await db.issuer.findUnique({ where: { id: body.issuerId }, select: { id: true, isArchived: true } });
    if (!issuer || issuer.isArchived) {
      validationError("issuerId", "Penerbit tidak ditemukan atau sudah diarsipkan.");
    }
    if (body.isDefault) {
      await db.bankAccount.updateMany({ where: { issuerId: body.issuerId, isDefault: true }, data: { isDefault: false } });
    }
    return db.bankAccount.create({
      data: {
        issuerId: body.issuerId,
        bankName: body.bankName,
        accountNumber: body.accountNumber,
        accountName: body.accountName,
        isDefault: body.isDefault ?? false,
      },
    });
  });
  return ok(bankAccountDto(row), {}, 201);
});
