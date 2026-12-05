import type { StaticContent } from "@prisma/client";
import { prisma } from "@/lib/server/db";
import { defaultStaticContent } from "@/lib/server/defaults";
import type { Locale } from "@/types/i18n";

export async function ensureContentRow(locale: Locale): Promise<StaticContent> {
  const existing = await prisma.staticContent.findUnique({ where: { locale } });
  if (existing) return existing;

  const content = defaultStaticContent(locale);
  return prisma.staticContent.upsert({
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
}

export function contentStatus(row: StaticContent) {
  return {
    draftVersion: row.draftVersion,
    publishedVersion: row.publishedVersion,
    hasUnpublishedChanges: JSON.stringify(row.draft) !== JSON.stringify(row.published),
    updatedAt: row.updatedAt,
    updatedBy: row.updatedById,
    publishedAt: row.publishedAt,
    publishedBy: row.publishedById,
  };
}
