import { ApiError, withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withApi(async (request: Request) => {
  await requireRole(request, ["admin"]);
  throw new ApiError(410, "CUSTOMER_DB_REMOVED", "Database pelanggan sudah dihapus. Data pelanggan diisi manual pada setiap invoice.");
});

export const POST = withApi(async (request: Request) => {
  await requireRole(request, ["admin"]);
  throw new ApiError(410, "CUSTOMER_DB_REMOVED", "Database pelanggan sudah dihapus. Data pelanggan diisi manual pada setiap invoice.");
});
