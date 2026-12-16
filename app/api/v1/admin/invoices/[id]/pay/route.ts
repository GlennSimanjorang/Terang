import { ok, parseJson, validate, withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { paySchema } from "@/lib/server/invoice-schemas";
import { markInvoicePaid } from "@/lib/server/invoices";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export const POST = withApi<Context>(async (request, { params }) => {
  await requireRole(request, ["admin"]);
  const { id } = await params;
  const body = validate(paySchema, await parseJson(request));
  return ok(await markInvoicePaid(id, body.paidAt));
});
