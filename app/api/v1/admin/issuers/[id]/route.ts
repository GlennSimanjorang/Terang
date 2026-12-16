import { notFound, ok, parseJson, validate, withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { prisma } from "@/lib/server/db";
import { issuerData, issuerDto, issuerMediaReferences, issuerUpdateSchema } from "@/lib/server/invoice-masters";
import { lockMediaReferences, mediaTransaction } from "@/lib/server/media-references";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export const GET = withApi<Context>(async (request, context) => {
  await requireRole(request, ["admin"]);
  const { id } = await context.params;
  const row = await prisma.issuer.findUnique({ where: { id } });
  if (!row) notFound("Penerbit tidak ditemukan.");
  return ok(issuerDto(row));
});

export const PUT = withApi<Context>(async (request, context) => {
  await requireRole(request, ["admin"]);
  const { id } = await context.params;
  const body = validate(issuerUpdateSchema, await parseJson(request));
  const row = await mediaTransaction(async (db) => {
    await lockMediaReferences(db, issuerMediaReferences(body));
    const existing = await db.issuer.findUnique({ where: { id }, select: { id: true } });
    if (!existing) notFound("Penerbit tidak ditemukan.");
    return db.issuer.update({ where: { id }, data: issuerData(body) });
  });
  return ok(issuerDto(row));
});
