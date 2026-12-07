import { ApiError, notFound, ok, withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { mediaPublicSelect } from "@/lib/server/collections";
import { prisma } from "@/lib/server/db";
import { mediaTransaction } from "@/lib/server/media-references";
import { removeUpload } from "@/lib/server/media-storage";
import { findMediaUsage } from "@/lib/server/media-usage";
import { triggerRevalidate } from "@/lib/server/revalidate";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export const GET = withApi<Context>(async (request, context) => {
  await requireRole(request, ["admin", "editor"]);
  const { id } = await context.params;
  const media = await prisma.media.findUnique({ where: { id }, select: mediaPublicSelect });
  if (!media) notFound("Media tidak ditemukan.");
  return ok(media);
});

export const DELETE = withApi<Context>(async (request, context) => {
  await requireRole(request, ["admin"]);
  const { id } = await context.params;

  const media = await mediaTransaction(async (db) => {
    // Reference writers hold shared locks through commit. Scan only after taking the exclusive lock.
    const [locked] = await db.$queryRaw<Array<{ url: string; storagePath: string | null }>>`
      SELECT "url", "storagePath" FROM "Media" WHERE "id" = ${id} FOR UPDATE
    `;
    if (!locked) notFound("Media tidak ditemukan.");

    const usage = await findMediaUsage(db, id, locked.url);
    if (usage.length > 0) {
      throw new ApiError(409, "MEDIA_IN_USE", "Media masih dipakai dan tidak dapat dihapus.",
        usage.map((path) => ({ path, message: "Media masih direferensikan." })),
      );
    }

    await db.media.delete({ where: { id } });
    return locked;
  });

  if (media.storagePath) await removeUpload(media.url);
  triggerRevalidate("collection.changed", ["content", "projects", "gallery", "clients-trust"], ["id", "en"]);
  return ok({ deleted: true });
});
