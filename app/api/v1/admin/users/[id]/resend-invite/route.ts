import { fail, withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";

export const runtime = "nodejs";

export const POST = withApi(async (request: Request) => {
  await requireRole(request, ["admin"]);
  return fail(410, "INVITATION_RETIRED", "Undangan akun sudah dihentikan.");
});
