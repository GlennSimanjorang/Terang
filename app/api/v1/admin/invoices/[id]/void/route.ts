import { ok, parseJson, validate, withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { voidSchema } from "@/lib/server/invoice-schemas";
import { voidInvoice } from "@/lib/server/invoices";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export const POST = withApi<Context>(async (request, { params }) => {
  await requireRole(request, ["admin"]);
  const { id } = await params;
  const body = validate(voidSchema, await parseJson(request));
  return ok(await voidInvoice(id, body.reason));
});
