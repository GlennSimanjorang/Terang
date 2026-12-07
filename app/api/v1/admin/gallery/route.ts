import { asJson, ok, parseJson, validate, validationError, withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { galleryCreateSchema, mediaPublicSelect } from "@/lib/server/collections";
import { withCollectionMedia } from "@/lib/server/media-references";
import { prisma } from "@/lib/server/db";
import { singleQueryParam } from "@/lib/server/query";
import { triggerRevalidate } from "@/lib/server/revalidate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function optionalBoolean(value: string | undefined, field: string) {
  if (value === undefined) return undefined;
  if (value === "true") return true;
  if (value === "false") return false;
  validationError(field, "Gunakan true atau false.");
}

export const GET = withApi(async (request: Request) => {
  await requireRole(request, ["admin", "editor"]);
  const url = new URL(request.url);
  const isPublished = optionalBoolean(singleQueryParam(url.searchParams, "isPublished"), "isPublished");
  const isPlaceholder = optionalBoolean(singleQueryParam(url.searchParams, "isPlaceholder"), "isPlaceholder");
  const items = await prisma.galleryItem.findMany({
    where: {
      ...(isPublished === undefined ? {} : { isPublished }),
      ...(isPlaceholder === undefined ? {} : { isPlaceholder }),
    },
    orderBy: [{ order: "asc" }, { id: "asc" }],
    include: { media: { select: mediaPublicSelect } },
  });
  return ok(items);
});

export const POST = withApi(async (request: Request) => {
  await requireRole(request, ["admin", "editor"]);
  const body = validate(galleryCreateSchema, await parseJson(request));
  const max = await prisma.galleryItem.aggregate({ _max: { order: true } });

  const item = await withCollectionMedia(body.mediaId, (db) => db.galleryItem.create({
    data: {
      mediaId: body.mediaId,
      objectPosition: body.objectPosition ?? "50% 50%",
      order: body.order ?? (max._max.order ?? 0) + 10,
      isPlaceholder: body.isPlaceholder ?? false,
      isPublished: body.isPublished ?? true,
      translations: asJson(body.translations),
    },
    include: { media: { select: mediaPublicSelect } },
  }));
  triggerRevalidate("collection.changed", ["content", "gallery"], ["id", "en"]);
  return ok(item, {}, 201);
});
