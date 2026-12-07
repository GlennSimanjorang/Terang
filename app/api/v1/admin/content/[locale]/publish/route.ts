import { Prisma } from "@prisma/client";
import { ApiError, ok, parseJson, parseLocale, validate, withApi, asJson } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { validateContentForPublish, validateContentMedia } from "@/lib/server/content-admin";
import {
  assertDraftVersion, draftVersionRequestSchema, ensureContentRow, hasUnpublishedChanges, versionConflict,
} from "@/lib/server/content-store";
import { prisma } from "@/lib/server/db";
import { triggerRevalidate } from "@/lib/server/revalidate";

export const runtime = "nodejs";

type Context = { params: Promise<{ locale: string }> };

function nothingToPublish(): never {
  throw new ApiError(409, "NOTHING_TO_PUBLISH", "Draft tidak berbeda dari versi published.");
}

export const POST = withApi<Context>(async (request, context) => {
  const { user } = await requireRole(request, ["admin", "editor"]);
  const locale = parseLocale((await context.params).locale);
  const { baseVersion } = validate(draftVersionRequestSchema, await parseJson(request));
  const row = await ensureContentRow(locale);

  assertDraftVersion(row, baseVersion);
  if (!hasUnpublishedChanges(row)) nothingToPublish();
  if (row.publishedVersion >= baseVersion) versionConflict(row.draftVersion);

  const draft = validateContentForPublish(locale, row.draft);
  const snapshot = asJson(draft);
  const publishedAt = await prisma.$transaction(async (tx) => {
    await validateContentMedia(draft, tx);

    // Publication does not increment draftVersion. Guard both versions to claim this snapshot once.
    const committedAt = new Date();
    const updated = await tx.staticContent.updateMany({
      where: { locale, draftVersion: baseVersion, publishedVersion: row.publishedVersion },
      data: {
        published: snapshot,
        publishedVersion: baseVersion,
        publishedAt: committedAt,
        publishedById: user.id,
      },
    });
    if (updated.count === 0) {
      const current = await tx.staticContent.findUniqueOrThrow({ where: { locale } });
      assertDraftVersion(current, baseVersion);
      if (!hasUnpublishedChanges(current)) nothingToPublish();
      versionConflict(current.draftVersion);
    }

    try {
      await tx.contentVersion.create({
        data: {
          locale,
          version: baseVersion,
          content: snapshot,
          publishedAt: committedAt,
          publishedById: user.id,
        },
      });
    } catch (error) {
      // The transaction must roll back if a snapshot already occupies this version.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        versionConflict(baseVersion);
      }
      throw error;
    }

    return committedAt;
  }, { isolationLevel: "ReadCommitted" });

  triggerRevalidate("content.published", ["content"], [locale]);

  return ok({ publishedVersion: baseVersion, publishedAt: publishedAt.toISOString() }, { locale });
});
