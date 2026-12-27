import { NextResponse } from "next/server";
import { z } from "zod";
import { parseJson, validate, withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { invoiceInputSchema } from "@/lib/server/invoice-schemas";
import { previewInvoice } from "@/lib/server/invoices";

export const runtime = "nodejs";

const previewSchema = invoiceInputSchema.extend({ invoiceId: z.string().min(1).optional() });

export const POST = withApi(async (request: Request) => {
  await requireRole(request, ["admin"]);
  const { invoiceId, ...input } = validate(previewSchema, await parseJson(request));
  const bytes = await previewInvoice(input, invoiceId);
  return new NextResponse(new Uint8Array(bytes), {
    headers: { "Content-Type": "application/pdf", "Cache-Control": "private, no-store" },
  });
});
