import { ok, parseLocale, validate, withApi, asJson } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { assertDraftVersion, draftVersionRequestSchema, ensureContentRow, writeDraft } from "@/lib/server/content-store";
import { contentMediaReferences, lockMediaReferences, mediaTransaction } from "@/lib/server/media-references";
import { singleQueryParam } from "@/lib/server/query";

export const runtime = "nodejs";

type Context = { params: Promise<{ locale: string }> };

export const DELETE = withApi<Context>(async (request, context) => {
  const { user } = await requireRole(request, ["admin", "editor"]);
  const locale = parseLocale((await context.params).locale);
  const requestedVersion = singleQueryParam(new URL(request.url).searchParams, "baseVersion");
  const row = await ensureContentRow(locale);
  const baseVersion = requestedVersion === undefined
    ? row.draftVersion
    : validate(draftVersionRequestSchema, { baseVersion: Number(requestedVersion) }).baseVersion;
  assertDraftVersion(row, baseVersion);

  const updated = await mediaTransaction(async (db) => {
    await lockMediaReferences(db, contentMediaReferences(row.published));
    return writeDraft(
      { locale, draftVersion: baseVersion, publishedVersion: row.publishedVersion },
      asJson(row.published),
      user.id,
      db,
    );
  });

  return ok(
    {
      draftVersion: updated.draftVersion,
      hasUnpublishedChanges: false,
    },
    { locale },
  );
});
