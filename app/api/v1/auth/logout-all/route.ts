import { ok, withApi } from "@/lib/server/api";
import { authenticate, revokeAllSessions } from "@/lib/server/auth";

export const runtime = "nodejs";

export const POST = withApi(async (request: Request) => {
  const { user } = await authenticate(request);
  await revokeAllSessions(user.id);
  return ok({ loggedOutAll: true });
});
