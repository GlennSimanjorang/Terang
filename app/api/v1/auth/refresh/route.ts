import { z } from "zod";
import { ApiError, ok, parseJson, validate, withApi } from "@/lib/server/api";
import { authPayload, createSession, hashToken, revokeSessionFamily, withUserLock } from "@/lib/server/auth";
import { prisma } from "@/lib/server/db";

export const runtime = "nodejs";

const schema = z.object({
  refreshToken: z.string().min(1, "Refresh token wajib dikirim."),
});

function invalidRefresh(): never {
  throw new ApiError(401, "INVALID_REFRESH_TOKEN", "Refresh token tidak dikenal atau kedaluwarsa.");
}

export const POST = withApi(async (request: Request) => {
  const body = validate(schema, await parseJson(request));
  const refreshTokenHash = hashToken(body.refreshToken);
  const owner = await prisma.session.findUnique({ where: { refreshTokenHash }, select: { userId: true } });
  if (!owner) invalidRefresh();

  const result = await withUserLock(owner.userId, async (db) => {
    const session = await db.session.findUnique({ where: { refreshTokenHash }, include: { user: true } });
    const now = new Date();
    if (!session || session.userId !== owner.userId || session.expiresAt <= now) invalidRefresh();
    if (session.user.status === "disabled") {
      throw new ApiError(403, "ACCOUNT_DISABLED", "Akun dinonaktifkan.");
    }
    if (session.user.status !== "active") invalidRefresh();

    if (session.revokedAt) {
      if (!session.replacedBySessionId) invalidRefresh();
      await revokeSessionFamily(db, session.userId, session.id);
      return null;
    }

    const tokens = await createSession(session.user, db);
    await db.session.update({
      where: { id: session.id },
      data: { revokedAt: now, replacedBySessionId: tokens.sessionId, lastUsedAt: now },
    });
    return authPayload(session.user, tokens);
  });

  // Respond after commit so reporting reuse cannot roll back family revocation.
  if (!result) {
    throw new ApiError(401, "REFRESH_TOKEN_REUSED", "Refresh token sudah dipakai. Sesi ini dicabut; silakan login ulang.");
  }
  return ok(result);
});
