import { z } from "zod";
import { asJson, ok, parseJson, parseLocale, validate, withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { validateContentMedia, validateContentPatch } from "@/lib/server/content-admin";
import {
  assertDraftVersion, contentStatus, draftVersionRequestSchema, ensureContentRow, hasUnpublishedChanges, writeDraft,
} from "@/lib/server/content-store";
import { mediaTransaction } from "@/lib/server/media-references";
import { withHeroHeading } from "@/lib/server/defaults";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ locale: string }> };

const patchSchema = draftVersionRequestSchema.extend({
  content: z.unknown(),
});

export const GET = withApi<Context>(async (request, context) => {
  await requireRole(request, ["admin", "editor"]);
  const locale = parseLocale((await context.params).locale);
  const row = await ensureContentRow(locale);

  return ok({
    draft: withHeroHeading(row.draft),
    published: withHeroHeading(row.published),
    status: contentStatus(row),
  }, { locale });
});

export const PATCH = withApi<Context>(async (request, context) => {
  const { user } = await requireRole(request, ["admin", "editor"]);
  const locale = parseLocale((await context.params).locale);
  const body = validate(patchSchema, await parseJson(request));
  const patch = validateContentPatch(body.content);
  const row = await ensureContentRow(locale);
  assertDraftVersion(row, body.baseVersion);

  const draft = { ...(row.draft as Record<string, unknown>), ...patch };
  const updated = await mediaTransaction(async (tx) => {
    await validateContentMedia(patch, tx);
    return writeDraft({ locale, draftVersion: body.baseVersion }, asJson(draft), user.id, tx);
  });

  return ok(
    {
      draftVersion: updated.draftVersion,
      hasUnpublishedChanges: hasUnpublishedChanges(updated),
    },
    { locale },
  );
});
