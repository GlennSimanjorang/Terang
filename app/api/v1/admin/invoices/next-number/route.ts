import { ok, validationError, withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { todayIso } from "@/lib/server/invoice-math";
import { getNextInvoiceNumberPreview } from "@/lib/server/invoices";
import { singleQueryParam } from "@/lib/server/query";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withApi(async (request: Request) => {
  await requireRole(request, ["admin"]);
  const params = new URL(request.url).searchParams;
  const issuerId = singleQueryParam(params, "issuerId")?.trim();
  if (!issuerId) {
    validationError("issuerId", "Template penerbit wajib diisi.");
  }
  const issueDate = singleQueryParam(params, "issueDate")?.trim() || todayIso();
  const number = await getNextInvoiceNumberPreview(issuerId, /^\d{4}-\d{2}-\d{2}$/.test(issueDate) ? issueDate : todayIso());
  return ok({ number });
});
