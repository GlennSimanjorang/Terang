import { ok, parseLocale, withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { prisma } from "@/lib/server/db";
import { positiveIntegerParam } from "@/lib/server/query";

export const runtime = "nodejs";

type Context = { params: Promise<{ locale: string }> };

export const GET = withApi<Context>(async (request, context) => {
  await requireRole(request, ["admin", "editor"]);
  const locale = parseLocale((await context.params).locale);
  const limit = positiveIntegerParam(new URL(request.url).searchParams, "limit", 20, 50);

  const versions = await prisma.contentVersion.findMany({
    where: { locale },
    orderBy: [{ publishedAt: "desc" }, { version: "desc" }],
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
