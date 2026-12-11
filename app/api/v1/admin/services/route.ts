import { asJson, ok, parseJson, validate, withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { serviceCreateSchema } from "@/lib/server/collections";
import { prisma } from "@/lib/server/db";
import { withCollectionMedia } from "@/lib/server/media-references";
import { triggerRevalidate } from "@/lib/server/revalidate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withApi(async (request: Request) => {
  await requireRole(request, ["admin", "editor"]);
  const items = await prisma.service.findMany({ orderBy: [{ order: "asc" }, { id: "asc" }] });
  return ok(items);
});

export const POST = withApi(async (request: Request) => {
  await requireRole(request, ["admin", "editor"]);
  const body = validate(serviceCreateSchema, await parseJson(request));
  const max = await prisma.service.aggregate({ _max: { order: true } });
  const service = await withCollectionMedia(body.mediaId, db => db.service.create({
    data: {
      mediaId: body.mediaId,
      order: body.order ?? (max._max.order ?? 0) + 10,
      isPublished: body.isPublished ?? true,
      translations: asJson(body.translations),
    },
  }));
  triggerRevalidate("collection.changed", ["content", "services"], ["id", "en"]);
  return ok(service, {}, 201);
});
