import { z } from "zod";
import { ApiError, ok, parseJson, validate, withApi } from "@/lib/server/api";
import {
  hashToken, readAccessIdentity, requireActiveSession, revokeSessionFamily, withUserLock,
} from "@/lib/server/auth";

export const runtime = "nodejs";

const schema = z.object({
  refreshToken: z.string().min(1, "Refresh token wajib dikirim."),
});

export const POST = withApi(async (request: Request) => {
  const { userId, sessionId } = await readAccessIdentity(request);
  const body = validate(schema, await parseJson(request));

  await withUserLock(userId, async (db) => {
    const target = await db.session.findUnique({
      where: { refreshTokenHash: hashToken(body.refreshToken), userId },
      include: { user: true },
    });

    // An unexpired bearer and refresh credential from the same rotated member may
    // finish logout for that family only. They grant no ordinary API access.
    if (target?.id === sessionId && target.revokedAt && target.replacedBySessionId) {
      if (target.expiresAt <= new Date() || target.user.status !== "active") {
        throw new ApiError(401, "UNAUTHORIZED", "Sesi tidak aktif. Silakan login kembali.");
      }
    } else {
      await requireActiveSession(userId, sessionId, db);
    }

    if (target) await revokeSessionFamily(db, userId, target.id);
  });

  return ok({ loggedOut: true });
});
