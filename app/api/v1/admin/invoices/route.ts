import { ok, parseJson, validate, withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { createInvoiceSchema } from "@/lib/server/invoice-schemas";
import { createInvoice, listInvoices } from "@/lib/server/invoices";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withApi(async (request: Request) => {
  await requireRole(request, ["admin"]);
  const result = await listInvoices(new URL(request.url).searchParams);
  return ok(result.data, { pagination: result.pagination });
});

export const POST = withApi(async (request: Request) => {
  const { user } = await requireRole(request, ["admin"]);
  const { submissionId, ...body } = validate(createInvoiceSchema, await parseJson(request));
  const invoice = await createInvoice(body, user.id, submissionId);
  return ok(invoice, {}, 201);
});
