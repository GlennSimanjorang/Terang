import { notFound, ok, parseJson, validate, withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { reorderSchema } from "@/lib/server/collections";
import { prisma } from "@/lib/server/db";
import { triggerRevalidate } from "@/lib/server/revalidate";

export const runtime = "nodejs";

export const PATCH = withApi(async (request: Request) => {
  await requireRole(request, ["admin", "editor"]);
  const body = validate(reorderSchema, await parseJson(request));
  if (new Set(body.orderedIds).size !== body.orderedIds.length) {
    notFound("orderedIds mengandung id duplikat.");
  }

  const existing = await prisma.project.findMany({
    where: { id: { in: body.orderedIds } },
    select: { id: true },
  });
  if (existing.length !== body.orderedIds.length) {
    notFound("Ada id proyek yang tidak ditemukan.");
  }

  await prisma.$transaction(
    body.orderedIds.map((id, index) =>
      prisma.project.update({ where: { id }, data: { order: (index + 1) * 10 } }),
    ),
  );
  triggerRevalidate("collection.changed", ["content", "projects"], ["id", "en"]);
  return ok({ reordered: true });
});
