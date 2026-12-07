import { asJson, notFound, ok, parseJson, parseLocale, validate, withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import {
  assertDraftVersion, draftVersionRequestSchema, ensureContentRow, hasUnpublishedChanges, writeDraft,
} from "@/lib/server/content-store";
import { prisma } from "@/lib/server/db";

export const runtime = "nodejs";

type Context = { params: Promise<{ locale: string; version: string }> };

export const POST = withApi<Context>(async (request, context) => {
  const { user } = await requireRole(request, ["admin", "editor"]);
  const params = await context.params;
  const locale = parseLocale(params.locale);
  const version = Number(params.version);
  if (!Number.isInteger(version) || version <= 0) notFound("Versi tidak ditemukan.");

  const body = validate(draftVersionRequestSchema, await parseJson(request));
  const row = await ensureContentRow(locale);

  assertDraftVersion(row, body.baseVersion);

  const target = await prisma.contentVersion.findUnique({
    where: { locale_version: { locale, version } },
  });
  if (!target) notFound("Versi tidak ditemukan.");

  const updated = await writeDraft({ locale, draftVersion: body.baseVersion }, asJson(target.content), user.id);

  return ok(
    {
      draftVersion: updated.draftVersion,
      hasUnpublishedChanges: hasUnpublishedChanges(updated),
    },
    { locale },
  );
});
