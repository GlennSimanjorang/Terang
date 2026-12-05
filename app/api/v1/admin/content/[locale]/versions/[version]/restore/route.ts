import { z } from "zod";
import { ApiError, asJson, notFound, ok, parseJson, parseLocale, validate, withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { ensureContentRow } from "@/lib/server/content-store";
import { prisma } from "@/lib/server/db";

export const runtime = "nodejs";

type Context = { params: Promise<{ locale: string; version: string }> };

const schema = z.object({
  baseVersion: z.number().int().positive("baseVersion wajib berupa angka positif."),
});

export const POST = withApi<Context>(async (request, context) => {
  const { user } = await requireRole(request, ["admin", "editor"]);
  const params = await context.params;
  const locale = parseLocale(params.locale);
  const version = Number(params.version);
  if (!Number.isInteger(version) || version <= 0) notFound("Versi tidak ditemukan.");

  const body = validate(schema, await parseJson(request));
  const row = await ensureContentRow(locale);

  if (body.baseVersion !== row.draftVersion) {
    throw new ApiError(409, "VERSION_CONFLICT", "Draft sudah berubah. Muat ulang data terbaru.", [
      { path: "baseVersion", message: "Versi tidak cocok.", currentVersion: row.draftVersion },
    ]);
  }

  const target = await prisma.contentVersion.findUnique({
    where: { locale_version: { locale, version } },
  });
  if (!target) notFound("Versi tidak ditemukan.");

  const updated = await prisma.staticContent.update({
    where: { locale },
    data: {
      draft: asJson(target.content),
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
