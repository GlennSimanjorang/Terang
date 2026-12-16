import { notFound, ok, parseJson, validate, withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { prisma } from "@/lib/server/db";
import { sequenceDto, sequenceUpdateSchema } from "@/lib/server/invoice-masters";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

async function requireIssuer(id: string) {
  const issuer = await prisma.issuer.findUnique({ where: { id }, select: { id: true } });
  if (!issuer) notFound("Penerbit tidak ditemukan.");
}

export const GET = withApi<Context>(async (request, context) => {
  await requireRole(request, ["admin"]);
  const { id } = await context.params;
  await requireIssuer(id);
  const rows = await prisma.invoiceSequence.findMany({ where: { issuerId: id }, orderBy: { year: "asc" } });
  return ok(rows.map(sequenceDto));
});

export const PUT = withApi<Context>(async (request, context) => {
  await requireRole(request, ["admin"]);
  const { id } = await context.params;
  const body = validate(sequenceUpdateSchema, await parseJson(request));
  await requireIssuer(id);
  const lastNumber = body.nextNumber - 1;
  const row = await prisma.invoiceSequence.upsert({
    where: { issuerId_year: { issuerId: id, year: body.year } },
    create: { issuerId: id, year: body.year, lastNumber },
    update: { lastNumber },
  });
  return ok(sequenceDto(row));
});
