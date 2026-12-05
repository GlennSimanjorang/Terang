import { ok, parseLocale, withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { prisma } from "@/lib/server/db";

export const runtime = "nodejs";

type Context = { params: Promise<{ locale: string }> };

export const GET = withApi<Context>(async (request, context) => {
  await requireRole(request, ["admin", "editor"]);
  const locale = parseLocale((await context.params).locale);
  const limitParam = Number(new URL(request.url).searchParams.get("limit") ?? "20");
  const limit = Number.isFinite(limitParam)
    ? Math.min(50, Math.max(1, Math.trunc(limitParam)))
    : 20;

  const versions = await prisma.contentVersion.findMany({
    where: { locale },
    orderBy: { publishedAt: "desc" },
    take: limit,
    select: {
      version: true,
      publishedAt: true,
      publishedById: true,
    },
  });

  return ok(
    versions.map((version) => ({
      version: version.version,
      publishedAt: version.publishedAt,
      publishedBy: version.publishedById,
    })),
    { locale },
  );
});
