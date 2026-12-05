import { ok, parseLocale, withApi, asJson } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { ensureContentRow } from "@/lib/server/content-store";
import { prisma } from "@/lib/server/db";

export const runtime = "nodejs";

type Context = { params: Promise<{ locale: string }> };

export const DELETE = withApi<Context>(async (request, context) => {
  const { user } = await requireRole(request, ["admin", "editor"]);
  const locale = parseLocale((await context.params).locale);
  const row = await ensureContentRow(locale);

  const updated = await prisma.staticContent.update({
    where: { locale },
    data: {
      draft: asJson(row.published),
      draftVersion: row.draftVersion + 1,
      updatedById: user.id,
    },
  });

  return ok(
    {
      draftVersion: updated.draftVersion,
      hasUnpublishedChanges: false,
    },
    { locale },
  );
});
