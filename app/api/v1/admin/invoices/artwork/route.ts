import { NextResponse } from "next/server";
import sharp from "sharp";
import { z } from "zod";
import { validate, withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { prisma } from "@/lib/server/db";
import { effectiveArtwork } from "@/lib/server/invoice-pdf";
import { invoiceArtworkBytes } from "@/lib/server/invoice-pdf-storage";

export const runtime = "nodejs";

const query = z.strictObject({
  template: z.enum(["terang", "parataxis"]),
  slot: z.enum(["logo", "signature"]),
  media: z.string().min(1).max(128).optional(),
});

export const GET = withApi(async (request: Request) => {
  await requireRole(request, ["admin"]);
  const { template, slot, media } = validate(query, Object.fromEntries(new URL(request.url).searchParams));
  const headers = { "Cache-Control": "private, no-store" };
  try {
    const source = await invoiceArtworkBytes(prisma, media ?? null);
    const asset = await effectiveArtwork(template, slot, source);
    if (asset?.bytes) {
      const thumbnail = await sharp(asset.bytes).resize(360, 136, { fit: "inside", withoutEnlargement: true }).png().toBuffer();
      return NextResponse.json({ source: asset.configured ? "configured" : "default",
        url: "data:image/png;base64," + thumbnail.toString("base64") }, { headers });
    }
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    const unavailable = error instanceof Error &&
      (error.message.startsWith("Input buffer") || error.message === "Invalid managed upload URL");
    if (code !== "ENOENT" && code !== "P2025" && !unavailable) throw error;
  }
  return NextResponse.json({ source: "missing" }, { headers });
});
