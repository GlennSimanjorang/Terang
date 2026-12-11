import { isDeepStrictEqual } from "node:util";
import type { Prisma, StaticContent } from "@prisma/client";
import { z } from "zod";
import { ApiError } from "@/lib/server/api";
import { prisma } from "@/lib/server/db";
import { defaultStaticContent, withHeroHeading } from "@/lib/server/defaults";
import { contentMediaReferences, lockMediaReferences, mediaTransaction } from "@/lib/server/media-references";
import type { Locale } from "@/types/i18n";

export async function ensureContentRow(locale: Locale): Promise<StaticContent> {
  const existing = await prisma.staticContent.findUnique({ where: { locale } });
  if (existing) return existing;

  const content = defaultStaticContent(locale);
  return mediaTransaction(async (db) => {
    await lockMediaReferences(db, contentMediaReferences(content));
    return db.staticContent.upsert({
      where: { locale },
      update: {},
      create: {
        locale,
        draft: content,
        published: content,
        draftVersion: 1,
        publishedVersion: 1,
        publishedAt: new Date(),
      },
    });
  });
}

export function contentStatus(row: StaticContent) {
  return {
    draftVersion: row.draftVersion,
    publishedVersion: row.publishedVersion,
    hasUnpublishedChanges: hasUnpublishedChanges(row),
    updatedAt: row.updatedAt,
    updatedBy: row.updatedById,
    publishedAt: row.publishedAt,
    publishedBy: row.publishedById,
  };
}

export const draftVersionRequestSchema = z.object({
  baseVersion: z.number().int().positive("baseVersion wajib berupa angka positif."),
});

export function hasUnpublishedChanges(row: StaticContent) {
  return !isDeepStrictEqual(withHeroHeading(row.draft), withHeroHeading(row.published));
}

export function versionConflict(currentVersion: number): never {
  throw new ApiError(409, "VERSION_CONFLICT", "Konten sudah berubah. Muat ulang data terbaru.", [
    { path: "baseVersion", message: "Versi tidak cocok.", currentVersion },
  ]);
}

export function assertDraftVersion(row: StaticContent, baseVersion: number) {
  if (row.draftVersion !== baseVersion) versionConflict(row.draftVersion);
}

export async function writeDraft(
  where: { locale: string; draftVersion: number; publishedVersion?: number },
  draft: Prisma.InputJsonValue,
  userId: string,
  db: Prisma.TransactionClient = prisma,
) {
  const [updated] = await db.staticContent.updateManyAndReturn({
    where,
    data: { draft, draftVersion: { increment: 1 }, updatedById: userId },
  });
  if (updated) return updated;

  const current = await db.staticContent.findUniqueOrThrow({ where: { locale: where.locale } });
  return versionConflict(current.draftVersion);
}
