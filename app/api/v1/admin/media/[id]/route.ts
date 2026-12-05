import { unlink } from "node:fs/promises";
import { ApiError, notFound, ok, withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { prisma } from "@/lib/server/db";
import { findMediaUsage } from "@/lib/server/media-usage";
import { triggerRevalidate } from "@/lib/server/revalidate";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export const DELETE = withApi<Context>(async (request, context) => {
  await requireRole(request, ["admin"]);
  const { id } = await context.params;
  const media = await prisma.media.findUnique({ where: { id } });
  if (!media) notFound("Media tidak ditemukan.");

  const usage = await findMediaUsage(id, media.url);
  if (usage.length > 0) {
    throw new ApiError(
      409,
      "MEDIA_IN_USE",
      "Media masih dipakai dan tidak dapat dihapus.",
      usage.map((path) => ({ path, message: "Media masih direferensikan." })),
    );
  }

  if (media.storagePath) {
    try {
      await unlink(media.storagePath);
    } catch (error) {
      console.warn(`[media] gagal menghapus file ${media.storagePath}`, error);
    }
  }

  await prisma.media.delete({ where: { id } });
  triggerRevalidate(
    "collection.changed",
    ["content", "projects", "gallery", "clients-trust"],
    ["id", "en"],
  );
  return ok({ deleted: true });
});
