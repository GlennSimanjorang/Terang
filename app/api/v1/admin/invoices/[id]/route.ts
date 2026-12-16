import { ok, parseJson, validate, withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { invoiceInputSchema } from "@/lib/server/invoice-schemas";
import { deleteDraftInvoice, getInvoice, updateDraftInvoice } from "@/lib/server/invoices";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export const GET = withApi<Context>(async (request, { params }) => {
  await requireRole(request, ["admin"]);
  const { id } = await params;
  return ok(await getInvoice(id));
});

export const PUT = withApi<Context>(async (request, { params }) => {
  await requireRole(request, ["admin"]);
  const { id } = await params;
  const body = validate(invoiceInputSchema, await parseJson(request));
  return ok(await updateDraftInvoice(id, body));
});

export const DELETE = withApi<Context>(async (request, { params }) => {
  await requireRole(request, ["admin"]);
  const { id } = await params;
  await deleteDraftInvoice(id);
  return ok({ deleted: true });
});
