import { ApiError, withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withApi(async (request: Request) => {
  await requireRole(request, ["admin"]);
  throw new ApiError(410, "WORKFLOW_REMOVED", "Alur penerbitan terpisah sudah dihapus. Nomor diberikan saat invoice disimpan.");
});
