import { notFound, ok, parseJson, validate, withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { prisma } from "@/lib/server/db";
import { bankAccountDto, bankAccountUpdateSchema } from "@/lib/server/invoice-masters";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export const GET = withApi<Context>(async (request, { params }) => {
  await requireRole(request, ["admin"]);
  const { id } = await params;
  const row = await prisma.bankAccount.findUnique({ where: { id } });
  if (!row) notFound("Rekening bank tidak ditemukan.");
  return ok(bankAccountDto(row));
});

export const PUT = withApi<Context>(async (request, { params }) => {
  await requireRole(request, ["admin"]);
  const { id } = await params;
  const body = validate(bankAccountUpdateSchema, await parseJson(request));
  const row = await prisma.$transaction(async (db) => {
    const existing = await db.bankAccount.findUnique({ where: { id }, select: { id: true, issuerId: true } });
    if (!existing) notFound("Rekening bank tidak ditemukan.");
    if (body.isDefault === true) {
      await db.bankAccount.updateMany({
        where: { issuerId: existing.issuerId, isDefault: true, id: { not: id } },
        data: { isDefault: false },
      });
    }
    return db.bankAccount.update({ where: { id }, data: body });
  });
  return ok(bankAccountDto(row));
});
