import { asJson, notFound, ok, parseJson, validate, withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { galleryUpdateSchema, mediaPublicSelect } from "@/lib/server/collections";
import { withCollectionMedia } from "@/lib/server/media-references";
import { prisma } from "@/lib/server/db";
import { triggerRevalidate } from "@/lib/server/revalidate";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export const GET = withApi<Context>(async (request, context) => {
  await requireRole(request, ["admin", "editor"]);
  const { id } = await context.params;
  const item = await prisma.galleryItem.findUnique({
    where: { id },
    include: { media: { select: mediaPublicSelect } },
  });
  if (!item) notFound("Foto galeri tidak ditemukan.");
  return ok(item);
});

export const PUT = withApi<Context>(async (request, context) => {
  await requireRole(request, ["admin", "editor"]);
  const { id } = await context.params;
  const body = validate(galleryUpdateSchema, await parseJson(request));

  const existing = await prisma.galleryItem.findUnique({ where: { id }, select: { id: true } });
  if (!existing) notFound("Foto galeri tidak ditemukan.");

  const item = await withCollectionMedia(body.mediaId, (db) => db.galleryItem.update({
    where: { id },
    data: {
      ...(body.mediaId === undefined ? {} : { mediaId: body.mediaId }),
      ...(body.objectPosition === undefined ? {} : { objectPosition: body.objectPosition }),
      ...(body.order === undefined ? {} : { order: body.order }),
      ...(body.isPlaceholder === undefined ? {} : { isPlaceholder: body.isPlaceholder }),
      ...(body.isPublished === undefined ? {} : { isPublished: body.isPublished }),
      ...(body.translations === undefined ? {} : { translations: asJson(body.translations) }),
    },
    include: { media: { select: mediaPublicSelect } },
  }));
  triggerRevalidate("collection.changed", ["content", "gallery"], ["id", "en"]);
  return ok(item);
});

export const DELETE = withApi<Context>(async (request, context) => {
  await requireRole(request, ["admin"]);
  const { id } = await context.params;
  await prisma.galleryItem.delete({ where: { id } });
  triggerRevalidate("collection.changed", ["content", "gallery"], ["id", "en"]);
  return ok({ deleted: true });
});
