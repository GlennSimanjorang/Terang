import { ApiError, notFound, ok, parseJson, validate, withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { clientUpdateSchema, mediaPublicSelect } from "@/lib/server/collections";
import { withCollectionMedia } from "@/lib/server/media-references";
import { prisma } from "@/lib/server/db";
import { triggerRevalidate } from "@/lib/server/revalidate";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export const GET = withApi<Context>(async (request, context) => {
  await requireRole(request, ["admin", "editor"]);
  const { id } = await context.params;
  const client = await prisma.client.findUnique({
    where: { id },
    include: { media: { select: mediaPublicSelect } },
  });
  if (!client) notFound("Logo klien tidak ditemukan.");
  return ok(client);
});

export const PUT = withApi<Context>(async (request, context) => {
  const { user } = await requireRole(request, ["admin", "editor"]);
  const { id } = await context.params;
  const body = validate(clientUpdateSchema, await parseJson(request));
  if (body.isApproved === true && user.role !== "admin") {
    throw new ApiError(403, "FORBIDDEN", "Hanya admin yang dapat menyetujui logo klien.");
  }

  const existing = await prisma.client.findUnique({ where: { id }, select: { id: true } });
  if (!existing) notFound("Logo klien tidak ditemukan.");

  const isApproved = user.role === "admin" ? body.isApproved : undefined;

  const client = await withCollectionMedia(body.mediaId, (db) => db.client.update({
    where: { id },
    data: {
      ...(body.name === undefined ? {} : { name: body.name }),
      ...(body.mediaId === undefined ? {} : { mediaId: body.mediaId }),
      ...(body.alt === undefined ? {} : { alt: body.alt }),
      ...(body.width === undefined ? {} : { width: body.width }),
      ...(body.order === undefined ? {} : { order: body.order }),
      ...(isApproved === undefined ? {} : { isApproved }),
      ...(body.isPublished === undefined ? {} : { isPublished: body.isPublished }),
    },
    include: { media: { select: mediaPublicSelect } },
  }));
  triggerRevalidate("collection.changed", ["content", "clients-trust"], ["id", "en"]);
  return ok(client);
});

export const DELETE = withApi<Context>(async (request, context) => {
  await requireRole(request, ["admin"]);
  const { id } = await context.params;
  await prisma.client.delete({ where: { id } });
  triggerRevalidate("collection.changed", ["content", "clients-trust"], ["id", "en"]);
  return ok({ deleted: true });
});
