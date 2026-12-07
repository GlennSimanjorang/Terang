import { ok, parseJson, validate, withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { reorderCollection, reorderSchema } from "@/lib/server/collections";
import { triggerRevalidate } from "@/lib/server/revalidate";

export const runtime = "nodejs";

export const PATCH = withApi(async (request: Request) => {
  await requireRole(request, ["admin", "editor"]);
  const body = validate(reorderSchema, await parseJson(request));
  await reorderCollection("testimonials", body.orderedIds);
  triggerRevalidate("collection.changed", ["content", "clients-trust"], ["id", "en"]);
  return ok({ reordered: true });
});
