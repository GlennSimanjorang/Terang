import { ApiError, ok, parseJson, validate, withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { clientCreateSchema, mediaPublicSelect } from "@/lib/server/collections";
import { withCollectionMedia } from "@/lib/server/media-references";
import { prisma } from "@/lib/server/db";
import { triggerRevalidate } from "@/lib/server/revalidate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withApi(async (request: Request) => {
  await requireRole(request, ["admin", "editor"]);
  const items = await prisma.client.findMany({
    orderBy: [{ order: "asc" }, { id: "asc" }],
    include: { media: { select: mediaPublicSelect } },
  });
  return ok(items);
});

export const POST = withApi(async (request: Request) => {
  const { user } = await requireRole(request, ["admin", "editor"]);
  const body = validate(clientCreateSchema, await parseJson(request));
  if (body.isApproved === true && user.role !== "admin") {
    throw new ApiError(403, "FORBIDDEN", "Hanya admin yang dapat menyetujui logo klien.");
  }
  const max = await prisma.client.aggregate({ _max: { order: true } });

  const client = await withCollectionMedia(body.mediaId, (db) => db.client.create({
    data: {
      name: body.name,
      mediaId: body.mediaId,
      alt: body.alt,
      width: body.width ?? 120,
      order: body.order ?? (max._max.order ?? 0) + 10,
      isApproved: user.role === "admin" ? body.isApproved ?? false : false,
      isPublished: body.isPublished ?? true,
    },
    include: { media: { select: mediaPublicSelect } },
  }));
  triggerRevalidate("collection.changed", ["content", "clients-trust"], ["id", "en"]);
  return ok(client, {}, 201);
});
