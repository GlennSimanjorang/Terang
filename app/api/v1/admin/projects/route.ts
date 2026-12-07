import { asJson, ok, parseJson, validate, withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { projectCreateSchema, uniqueProjectSlug } from "@/lib/server/collections";
import { withCollectionMedia } from "@/lib/server/media-references";
import { prisma } from "@/lib/server/db";
import { triggerRevalidate } from "@/lib/server/revalidate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withApi(async (request: Request) => {
  await requireRole(request, ["admin", "editor"]);
  const items = await prisma.project.findMany({ orderBy: [{ order: "asc" }, { id: "asc" }] });
  return ok(items);
});

export const POST = withApi(async (request: Request) => {
  await requireRole(request, ["admin", "editor"]);
  const body = validate(projectCreateSchema, await parseJson(request));
  const max = await prisma.project.aggregate({ _max: { order: true } });
  const slug = body.slug ?? (await uniqueProjectSlug(body.translations.id.title));

  const project = await withCollectionMedia(body.mediaId, (db) => db.project.create({
    data: {
      slug,
      mediaId: body.mediaId ?? null,
      order: body.order ?? (max._max.order ?? 0) + 10,
      isFeatured: body.isFeatured ?? false,
      isPublished: body.isPublished ?? true,
      translations: asJson(body.translations),
    },
  }));
  triggerRevalidate("collection.changed", ["content", "projects"], ["id", "en"]);
  return ok(project, {}, 201);
});
