import { ApiError, ok, withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { prisma } from "@/lib/server/db";
import { issuerDto } from "@/lib/server/invoice-masters";
import { normalizeTemplateKey } from "@/lib/server/invoice-templates";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withApi(async (request: Request) => {
  await requireRole(request, ["admin"]);
  const rows = await prisma.issuer.findMany({
    where: { isArchived: false },
    include: {
      bankAccounts: {
        orderBy: [{ isDefault: "desc" }, { id: "asc" }],
      },
    },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });
  // Refinement v2 §3.1: expose only the two fixed templates (TERANG first, then PARATAXIS).
  const byTemplate = new Map<string, (typeof rows)[number]>();
  for (const row of rows) {
    const key = normalizeTemplateKey(row.templateKey);
    if (key && !byTemplate.has(key)) byTemplate.set(key, row);
  }
  const ordered = ["terang", "parataxis"]
    .map((key) => byTemplate.get(key))
    .filter((row): row is (typeof rows)[number] => Boolean(row));
  return ok(ordered.map(issuerDto));
});

export const POST = withApi(async (request: Request) => {
  await requireRole(request, ["admin"]);
  throw new ApiError(403, "FIXED_ISSUERS", "Template penerbit tetap (TERANG dan PARATAXIS) dan tidak dapat ditambah.");
});
