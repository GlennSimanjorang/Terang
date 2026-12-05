import { z } from "zod";
import { ApiError, ok, parseJson, validate, withApi } from "@/lib/server/api";
import { hashPassword, hashToken, revokeAllSessions } from "@/lib/server/auth";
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

  if (!reset || reset.usedAt || reset.expiresAt.getTime() <= Date.now()) {
    throw new ApiError(400, "INVALID_TOKEN", "Token reset tidak valid, kedaluwarsa, atau sudah dipakai.");
  }

  if (body.newPassword.toLowerCase() === reset.user.email.toLowerCase()) {
    throw new ApiError(422, "VALIDATION_ERROR", "Password tidak boleh sama dengan email.", [
      { path: "newPassword", message: "Password tidak boleh sama dengan email." },
    ]);
  }

  const passwordHash = await hashPassword(body.newPassword);
  await prisma.$transaction([
    prisma.user.update({
      where: { id: reset.userId },
      data: { passwordHash },
    }),
    prisma.passwordResetToken.update({
      where: { id: reset.id },
      data: { usedAt: new Date() },
    }),
    prisma.passwordResetToken.updateMany({
      where: { userId: reset.userId, usedAt: null },
      data: { usedAt: new Date() },
    }),
  ]);
  await revokeAllSessions(reset.userId);

  return ok({ reset: true });
});
