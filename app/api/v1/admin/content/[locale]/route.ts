import { z } from "zod";
import { ApiError, asJson, ok, parseJson, parseLocale, validate, withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { validateContentPatch, validateSeoLimits } from "@/lib/server/content-admin";
import { contentStatus, ensureContentRow } from "@/lib/server/content-store";
import { prisma } from "@/lib/server/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ locale: string }> };

const patchSchema = z.object({
  baseVersion: z.number().int().positive("baseVersion wajib berupa angka positif."),
  content: z.unknown(),
});

export const GET = withApi<Context>(async (request, context) => {
  await requireRole(request, ["admin", "editor"]);
  const locale = parseLocale((await context.params).locale);
  const row = await ensureContentRow(locale);

  return ok({
    draft: row.draft,
    published: row.published,
    status: contentStatus(row),
  }, { locale });
});

export const PATCH = withApi<Context>(async (request, context) => {
  const { user } = await requireRole(request, ["admin", "editor"]);
  const locale = parseLocale((await context.params).locale);
  const body = validate(patchSchema, await parseJson(request));
  const patch = validateContentPatch(body.content);
  await validateSeoLimits((patch as Record<string, unknown>).seo);
  const row = await ensureContentRow(locale);

  if (body.baseVersion !== row.draftVersion) {
    throw new ApiError(409, "VERSION_CONFLICT", "Draft sudah berubah. Muat ulang data terbaru.", [
      { path: "baseVersion", message: "Versi tidak cocok.", currentVersion: row.draftVersion },
    ]);
  }

  const draft = { ...(row.draft as Record<string, unknown>), ...patch };
  const updated = await prisma.staticContent.update({
    where: { locale },
    data: {
      draft: asJson(draft),
      draftVersion: row.draftVersion + 1,
      updatedById: user.id,
    },
  });

  return ok(
    {
      draftVersion: updated.draftVersion,
      hasUnpublishedChanges: JSON.stringify(updated.draft) !== JSON.stringify(updated.published),
    },
    { locale },
  );
});
