import { ApiError, ok, withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { prisma } from "@/lib/server/db";
import { bankAccountDto } from "@/lib/server/invoice-masters";
import { singleQueryParam } from "@/lib/server/query";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withApi(async (request: Request) => {
  await requireRole(request, ["admin"]);
  const issuerId = singleQueryParam(new URL(request.url).searchParams, "issuerId")?.trim();
  const rows = await prisma.bankAccount.findMany({
    where: {
      ...(issuerId ? { issuerId } : {}),
      isArchived: false,
    },
    orderBy: [{ isDefault: "desc" }, { id: "asc" }],
  });
  return ok(rows.map(bankAccountDto));
});

export const POST = withApi(async (request: Request) => {
  await requireRole(request, ["admin"]);
  throw new ApiError(403, "SINGLE_BANK_ACCOUNT", "Setiap template menggunakan satu rekening tetap. Ubah melalui tab Pengaturan.");
});
