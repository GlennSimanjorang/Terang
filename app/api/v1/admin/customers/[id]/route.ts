import { notFound, ok, parseJson, validate, withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { prisma } from "@/lib/server/db";
import { customerData, customerDto, customerUpdateSchema } from "@/lib/server/invoice-masters";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export const GET = withApi<Context>(async (request, { params }) => {
  await requireRole(request, ["admin"]);
  const { id } = await params;
  const row = await prisma.customer.findUnique({ where: { id } });
  if (!row) notFound("Pelanggan tidak ditemukan.");
  return ok(customerDto(row));
});

export const PUT = withApi<Context>(async (request, { params }) => {
  await requireRole(request, ["admin"]);
  const { id } = await params;
  const body = validate(customerUpdateSchema, await parseJson(request));
  if (!await prisma.customer.findUnique({ where: { id }, select: { id: true } })) {
    notFound("Pelanggan tidak ditemukan.");
  }
  const row = await prisma.customer.update({ where: { id }, data: customerData(body) });
  return ok(customerDto(row));
});
