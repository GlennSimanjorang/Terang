import { isoDate } from "@/lib/server/invoice-schemas";
import { ok, validate, validationError, withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { todayIso } from "@/lib/server/invoice-math";
import { getNextInvoiceNumberPreview } from "@/lib/server/invoice-numbering";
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
  const issueDate = validate(isoDate, singleQueryParam(params, "issueDate") ?? todayIso());
  return ok(await getNextInvoiceNumberPreview(issuerId, issueDate));
});
