import { z } from "zod";
import { ok, parseJson, validate, withApi } from "@/lib/server/api";
import { authenticate, hashToken, revokeSession } from "@/lib/server/auth";
import { prisma } from "@/lib/server/db";

export const runtime = "nodejs";

const schema = z.object({
  refreshToken: z.string().min(1, "Refresh token wajib dikirim."),
});

export const POST = withApi(async (request: Request) => {
  const { user } = await authenticate(request);
  const body = validate(schema, await parseJson(request));
  const session = await prisma.session.findUnique({
    where: { refreshTokenHash: hashToken(body.refreshToken) },
  });

  if (session && session.userId === user.id) {
    await revokeSession(session.id);
  }

  return ok({ loggedOut: true });
});
