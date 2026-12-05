import { z } from "zod";
import { ApiError, ok, parseJson, validate, withApi } from "@/lib/server/api";
import {
  authPayload,
  createSession,
  hashToken,
  revokeAllSessions,
  revokeSession,
} from "@/lib/server/auth";
import { prisma } from "@/lib/server/db";

export const runtime = "nodejs";

const schema = z.object({
  refreshToken: z.string().min(1, "Refresh token wajib dikirim."),
});

export const POST = withApi(async (request: Request) => {
  const body = validate(schema, await parseJson(request));
  const session = await prisma.session.findUnique({
    where: { refreshTokenHash: hashToken(body.refreshToken) },
    include: { user: true },
  });

  if (!session) {
    throw new ApiError(401, "INVALID_REFRESH_TOKEN", "Refresh token tidak dikenal atau kedaluwarsa.");
  }

  if (session.revokedAt) {
    if (session.replacedBySessionId) {
      await revokeAllSessions(session.userId);
      throw new ApiError(
        401,
        "REFRESH_TOKEN_REUSED",
        "Refresh token sudah dipakai. Semua sesi dicabut; silakan login ulang.",
      );
    }
    throw new ApiError(
      401,
      "INVALID_REFRESH_TOKEN",
      "Sesi sudah berakhir. Silakan login kembali.",
    );
  }

  if (session.expiresAt.getTime() <= Date.now()) {
    throw new ApiError(401, "INVALID_REFRESH_TOKEN", "Refresh token sudah kedaluwarsa.");
  }

  if (session.user.status === "disabled") {
    throw new ApiError(403, "ACCOUNT_DISABLED", "Akun dinonaktifkan.");
  }

  const tokens = await createSession(session.user);
  const rotated = await prisma.session.updateMany({
    where: { id: session.id, revokedAt: null },
    data: {
      revokedAt: new Date(),
      replacedBySessionId: tokens.sessionId,
      lastUsedAt: new Date(),
    },
  });

  if (rotated.count === 0) {
    await revokeSession(tokens.sessionId);
    const latest = await prisma.session.findUnique({ where: { id: session.id } });
    if (latest?.replacedBySessionId) {
      await revokeAllSessions(session.userId);
      throw new ApiError(
        401,
        "REFRESH_TOKEN_REUSED",
        "Refresh token sudah dipakai. Semua sesi dicabut; silakan login ulang.",
      );
    }
    throw new ApiError(
      401,
      "INVALID_REFRESH_TOKEN",
      "Sesi sudah berakhir. Silakan login kembali.",
    );
  }

  return ok(authPayload(session.user, tokens));
});
