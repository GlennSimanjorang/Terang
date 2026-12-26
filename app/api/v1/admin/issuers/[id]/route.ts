import { changeNumbering } from "@/lib/server/invoice-numbering";
import { notFound, ok, parseJson, validate, validationError, withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { prisma } from "@/lib/server/db";
import { issuerDto, issuerSettingsData, issuerSettingsUpdateSchema } from "@/lib/server/invoice-masters";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export const GET = withApi<Context>(async (request, context) => {
  await requireRole(request, ["admin"]);
  const { id } = await context.params;
  const row = await prisma.issuer.findUnique({
    where: { id },
    include: { bankAccounts: { orderBy: [{ isDefault: "desc" }, { id: "asc" }] } },
  });
  if (!row) notFound("Penerbit tidak ditemukan.");
  return ok(issuerDto(row));
});

export const PUT = withApi<Context>(async (request, context) => {
  await requireRole(request, ["admin"]);
  const { id } = await context.params;
  const body = validate(issuerSettingsUpdateSchema, await parseJson(request));
  const row = await prisma.$transaction(async (db) => {
    if (body.numbering) await changeNumbering(db, id, body.numbering);
    const existing = await db.issuer.findUnique({
      where: { id },
      include: { bankAccounts: { orderBy: [{ isDefault: "desc" }, { id: "asc" }] } },
    });
    if (!existing) notFound("Penerbit tidak ditemukan.");
    for (const mediaId of [body.logoMediaId, body.signatureMediaId]) {
      if (mediaId && !await db.media.findFirst({ where: { id: mediaId, mimeType: { in: ["image/png", "image/jpeg"] } } })) {
        validationError("media", "Pilih PNG atau JPEG. Choose PNG or JPEG.");
      }
    }

    if (body.bankAccount) {
      const primary = existing.bankAccounts.find((b) => !b.isArchived && b.isDefault)
        ?? existing.bankAccounts.find((b) => !b.isArchived)
        ?? existing.bankAccounts[0];
      if (primary) {
        await db.bankAccount.update({
          where: { id: primary.id },
          data: {
            bankName: body.bankAccount.bankName,
            accountNumber: body.bankAccount.accountNumber,
            accountName: body.bankAccount.accountName,
            isDefault: true,
            isArchived: false,
          },
        });
      } else {
        await db.bankAccount.create({
          data: {
            issuerId: id,
            bankName: body.bankAccount.bankName,
            accountNumber: body.bankAccount.accountNumber,
            accountName: body.bankAccount.accountName,
            isDefault: true,
          },
        });
      }
    }

    return db.issuer.update({
      where: { id },
      data: issuerSettingsData(body, existing),
      include: { bankAccounts: { orderBy: [{ isDefault: "desc" }, { id: "asc" }] } },
    });
  });
  return ok(issuerDto(row));
});
