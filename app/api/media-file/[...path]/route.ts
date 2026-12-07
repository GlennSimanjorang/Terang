import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/db";
import { managedUploadPath } from "@/lib/server/media-references";
import { readUpload } from "@/lib/server/media-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ path: string[] }> };

export async function GET(_request: Request, context: Context) {
  const pathname = `/uploads/${(await context.params).path.join("/")}`;
  const missing = () => new NextResponse("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  if (managedUploadPath(pathname) !== pathname) return missing();
  const media = await prisma.media.findFirst({
    where: { url: { endsWith: pathname }, storagePath: { not: null } },
    select: { mimeType: true },
  });
  if (!media) return missing();

  try {
    const file = await readUpload(pathname);
    return new NextResponse(new Uint8Array(file), {
      headers: {
        "Content-Type": media.mimeType,
        "Content-Length": String(file.length),
        "Cache-Control": "public, max-age=0, must-revalidate",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return missing();
  }
}
