import { ok, withApi } from "@/lib/server/api";
import { authenticate, publicUser } from "@/lib/server/auth";

export const runtime = "nodejs";

export const GET = withApi(async (request: Request) => {
  const { user } = await authenticate(request);
  return ok(publicUser(user));
});
