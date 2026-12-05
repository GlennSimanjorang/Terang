import { z } from "zod";
import { ApiError, ok, parseJson, parseLocale, validate, withApi, asJson } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { incompleteContentPaths, isSameContent } from "@/lib/server/content-admin";
import { ensureContentRow } from "@/lib/server/content-store";
import { prisma } from "@/lib/server/db";
import { triggerRevalidate } from "@/lib/server/revalidate";

export const runtime = "nodejs";

type Context = { params: Promise<{ locale: string }> };

const schema = z.object({
  baseVersion: z.number().int().positive("baseVersion wajib berupa angka positif."),
});

export const POST = withApi<Context>(async (request, context) => {
  const { user } = await requireRole(request, ["admin", "editor"]);
  const locale = parseLocale((await context.params).locale);
  const body = validate(schema, await parseJson(request));
  const row = await ensureContentRow(locale);

  if (body.baseVersion !== row.draftVersion) {
    throw new ApiError(409, "VERSION_CONFLICT", "Draft sudah berubah. Muat ulang data terbaru.", [
      { path: "baseVersion", message: "Versi tidak cocok.", currentVersion: row.draftVersion },
    ]);
  }

  const missing = incompleteContentPaths(locale, row.draft);
  if (missing.length > 0) {
    throw new ApiError(
      422,
      "INCOMPLETE_CONTENT",
      "Konten belum lengkap untuk dipublikasikan.",
      missing.map((path) => ({ path, message: "Field wajib belum terisi." })),
    );
  }

  if (isSameContent(row.draft, row.published)) {
    throw new ApiError(409, "NOTHING_TO_PUBLISH", "Draft tidak berbeda dari versi published.");
  }

  const publishedAt = new Date();
  const publishedVersion = row.draftVersion;

  await prisma.$transaction([
    prisma.staticContent.update({
      where: { locale },
      data: {
        published: asJson(row.draft),
        publishedVersion,
        publishedAt,
        publishedById: user.id,
      },
    }),
    prisma.contentVersion.upsert({
      where: { locale_version: { locale, version: publishedVersion } },
      update: { content: asJson(row.draft), publishedAt, publishedById: user.id },
      create: {
        locale,
        version: publishedVersion,
        content: asJson(row.draft),
        publishedAt,
        publishedById: user.id,
      },
    }),
  ]);

  triggerRevalidate("content.published", ["content"], [locale]);

  return ok(
    {
      publishedVersion,
      publishedAt: publishedAt.toISOString(),
    },
    { locale },
  );
});
