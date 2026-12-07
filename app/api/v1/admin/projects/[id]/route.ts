import { asJson, notFound, ok, parseJson, validate, withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { projectUpdateSchema } from "@/lib/server/collections";
import { withCollectionMedia } from "@/lib/server/media-references";
import { prisma } from "@/lib/server/db";
import { triggerRevalidate } from "@/lib/server/revalidate";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export const GET = withApi<Context>(async (request, context) => {
  await requireRole(request, ["admin", "editor"]);
  const { id } = await context.params;
  const project = await prisma.project.findUnique({ where: { id } });
  if (!project) notFound("Proyek tidak ditemukan.");
  return ok(project);
});

export const PUT = withApi<Context>(async (request, context) => {
  await requireRole(request, ["admin", "editor"]);
  const { id } = await context.params;
  const body = validate(projectUpdateSchema, await parseJson(request));
  const existing = await prisma.project.findUnique({ where: { id }, select: { id: true } });
  if (!existing) notFound("Proyek tidak ditemukan.");

  const project = await withCollectionMedia(body.mediaId, (db) => db.project.update({
    where: { id },
    data: {
      ...(body.slug === undefined ? {} : { slug: body.slug }),
      ...(body.mediaId === undefined ? {} : { mediaId: body.mediaId }),
      ...(body.order === undefined ? {} : { order: body.order }),
      ...(body.isFeatured === undefined ? {} : { isFeatured: body.isFeatured }),
      ...(body.isPublished === undefined ? {} : { isPublished: body.isPublished }),
      ...(body.translations === undefined ? {} : { translations: asJson(body.translations) }),
    },
  }));
  triggerRevalidate("collection.changed", ["content", "projects"], ["id", "en"]);
  return ok(project);
});

export const DELETE = withApi<Context>(async (request, context) => {
  await requireRole(request, ["admin"]);
  const { id } = await context.params;
  await prisma.project.delete({ where: { id } });
  triggerRevalidate("collection.changed", ["content", "projects"], ["id", "en"]);
  return ok({ deleted: true });
});
