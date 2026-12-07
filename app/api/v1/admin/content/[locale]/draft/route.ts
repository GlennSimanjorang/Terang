import { ok, parseLocale, validate, withApi, asJson } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { assertDraftVersion, draftVersionRequestSchema, ensureContentRow, writeDraft } from "@/lib/server/content-store";

export const runtime = "nodejs";

type Context = { params: Promise<{ locale: string }> };

export const DELETE = withApi<Context>(async (request, context) => {
  const { user } = await requireRole(request, ["admin", "editor"]);
  const locale = parseLocale((await context.params).locale);
  const requestedVersion = new URL(request.url).searchParams.get("baseVersion");
  const row = await ensureContentRow(locale);
  const baseVersion = requestedVersion === null
    ? row.draftVersion
    : validate(draftVersionRequestSchema, { baseVersion: Number(requestedVersion) }).baseVersion;
  assertDraftVersion(row, baseVersion);

  const updated = await writeDraft(
    { locale, draftVersion: baseVersion, publishedVersion: row.publishedVersion },
    asJson(row.published),
    user.id,
  );

  return ok(
    {
      draftVersion: updated.draftVersion,
      hasUnpublishedChanges: false,
    },
    { locale },
  );
});
