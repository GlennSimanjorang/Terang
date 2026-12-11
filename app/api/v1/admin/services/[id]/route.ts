import { asJson, notFound, ok, parseJson, validate, withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { serviceUpdateSchema } from "@/lib/server/collections";
import { prisma } from "@/lib/server/db";
import { withCollectionMedia } from "@/lib/server/media-references";
import { triggerRevalidate } from "@/lib/server/revalidate";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export const GET = withApi<Context>(async (request, context) => {
  await requireRole(request, ["admin", "editor"]);
  const { id } = await context.params;
  const service = await prisma.service.findUnique({ where: { id } });
  if (!service) notFound("Layanan tidak ditemukan.");
  return ok(service);
});

export const PUT = withApi<Context>(async (request, context) => {
  await requireRole(request, ["admin", "editor"]);
  const { id } = await context.params;
  const body = validate(serviceUpdateSchema, await parseJson(request));
  const existing = await prisma.service.findUnique({ where: { id }, select: { id: true } });
  if (!existing) notFound("Layanan tidak ditemukan.");

  const service = await withCollectionMedia(body.mediaId, db => db.service.update({
    where: { id },
    data: {
      ...(body.order === undefined ? {} : { order: body.order }),
      ...(body.mediaId === undefined ? {} : { mediaId: body.mediaId }),
      ...(body.isPublished === undefined ? {} : { isPublished: body.isPublished }),
      ...(body.translations === undefined ? {} : { translations: asJson(body.translations) }),
    },
  }));
  triggerRevalidate("collection.changed", ["content", "services"], ["id", "en"]);
  return ok(service);
});

export const DELETE = withApi<Context>(async (request, context) => {
  await requireRole(request, ["admin"]);
  const { id } = await context.params;
  await prisma.service.delete({ where: { id } });
  triggerRevalidate("collection.changed", ["content", "services"], ["id", "en"]);
  return ok({ deleted: true });
});
