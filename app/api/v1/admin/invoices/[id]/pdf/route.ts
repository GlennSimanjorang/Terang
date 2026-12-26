import { NextResponse } from "next/server";
import { ok, parseJson, validate, withApi } from "@/lib/server/api";
import { z } from "zod";
import { requireRole } from "@/lib/server/auth";
import { readInvoicePdf } from "@/lib/server/invoice-pdf-storage";
import { generateLegacyPdf, getInvoiceRecord } from "@/lib/server/invoices";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

const confirmation = z.strictObject({ confirmed: z.literal(true), revision: z.number().int().nonnegative() });

export const POST = withApi<Context>(async (request, { params }) => {
  await requireRole(request, ["admin"]);
  const { id } = await params;
  const { revision } = validate(confirmation, await parseJson(request));
  return ok(await generateLegacyPdf(id, revision));
});

export const GET = withApi<Context>(async (request, { params }) => {
  await requireRole(request, ["admin"]);
  const { id } = await params;
  const record = await getInvoiceRecord(id);
  const pdf = await readInvoicePdf(record.pdfKey);
  const filename = record.number
    ? `${record.number.replace(/[^a-zA-Z0-9._ -]/g, "-")}.pdf`
    : `draft-${record.id}.pdf`;

  const isDownload = new URL(request.url).searchParams.get("download") === "1";
  const disposition = isDownload ? "attachment" : "inline";

  return new NextResponse(new Uint8Array(pdf), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${disposition}; filename="${filename}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    },
  });
});
