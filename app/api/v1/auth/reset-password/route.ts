import { z } from "zod";
import { ApiError, ok, parseJson, validate, withApi } from "@/lib/server/api";
import { hashPassword, hashToken, invalidatePasswordResets, revokeAllSessions, withUserLock } from "@/lib/server/auth";
import { prisma } from "@/lib/server/db";

export const runtime = "nodejs";

const schema = z.object({
  token: z.string().min(1, "Token wajib dikirim."),
  newPassword: z
    .string()
    .min(12, "Password minimal 12 karakter.")
    .max(128, "Password maksimal 128 karakter."),
});

export const POST = withApi(async (request: Request) => {
  const body = validate(schema, await parseJson(request));
  const reset = await prisma.passwordResetToken.findUnique({
    where: { tokenHash: hashToken(body.token) },
    include: { user: true },
  });

  const invalidToken = () => new ApiError(400, "INVALID_TOKEN", "Token reset tidak valid, kedaluwarsa, atau sudah dipakai.");
  if (!reset || reset.user.status !== "active" || reset.usedAt || reset.expiresAt <= new Date()) {
    throw invalidToken();
  }

  if (body.newPassword.toLowerCase() === reset.user.email.toLowerCase()) {
    throw new ApiError(422, "VALIDATION_ERROR", "Password tidak boleh sama dengan email.", [
      { path: "newPassword", message: "Password tidak boleh sama dengan email." },
    ]);
  }

  const passwordHash = await hashPassword(body.newPassword);
  await withUserLock(reset.userId, async (db) => {
    const user = await db.user.findUnique({ where: { id: reset.userId }, select: { status: true } });
    if (user?.status !== "active") throw invalidToken();

    const now = new Date();
    const claimed = await db.passwordResetToken.updateMany({
      where: { id: reset.id, userId: reset.userId, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    if (!claimed.count) throw invalidToken();

    await db.user.update({ where: { id: reset.userId }, data: { passwordHash } });
    await invalidatePasswordResets(db, reset.userId);
    await revokeAllSessions(db, reset.userId);
  });

  return ok({ reset: true });
});
