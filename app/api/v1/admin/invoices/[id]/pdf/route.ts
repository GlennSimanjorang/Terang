import { NextResponse } from "next/server";
import { withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { prisma } from "@/lib/server/db";
import { renderInvoicePdf } from "@/lib/server/invoice-pdf";
import { buildInvoicePdfModel } from "@/lib/server/invoice-pdf-model";
import { getInvoiceRecord } from "@/lib/server/invoices";
import { readUpload } from "@/lib/server/media-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

async function loadMediaBuffer(mediaId: string | null): Promise<Buffer | undefined> {
  if (!mediaId) return undefined;
  const media = await prisma.media.findUnique({ where: { id: mediaId }, select: { url: true } });
  if (!media) return undefined;
  try {
    return await readUpload(media.url);
  } catch (error) {
    console.warn("[invoice-pdf] Failed to read media upload", media.url, error instanceof Error ? error.message : "");
    return undefined;
  }
}

export const GET = withApi<Context>(async (request, { params }) => {
  await requireRole(request, ["admin"]);
  const { id } = await params;
  const record = await getInvoiceRecord(id);
  const model = buildInvoicePdfModel(record);

  const [logo, signature, footer] = await Promise.all([
    loadMediaBuffer(record.issuer.logoMediaId),
    loadMediaBuffer(record.issuer.signatureMediaId),
    loadMediaBuffer(record.issuer.footerMediaId),
  ]);

  const pdf = await renderInvoicePdf(model, { logo, signature, footer });
  const filename = record.number
    ? `${record.number.replaceAll("/", "-")}.pdf`
    : `draft-${record.id}.pdf`;

  const isDownload = new URL(request.url).searchParams.get("download") === "1";
  const disposition = isDownload ? "attachment" : "inline";

  return new NextResponse(new Uint8Array(pdf), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${disposition}; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
});
