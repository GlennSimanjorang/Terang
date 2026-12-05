import { z } from "zod";
import { ApiError, ok, parseJson, validate, withApi } from "@/lib/server/api";
import {
  authenticate,
  hashPassword,
  revokeAllSessions,
  verifyPassword,
} from "@/lib/server/auth";
import { prisma } from "@/lib/server/db";

export const runtime = "nodejs";

const schema = z.object({
  currentPassword: z.string().min(1, "Password saat ini wajib diisi."),
  newPassword: z
    .string()
    .min(12, "Password minimal 12 karakter.")
    .max(128, "Password maksimal 128 karakter."),
});

export const PATCH = withApi(async (request: Request) => {
  const { user, sessionId } = await authenticate(request);
  const body = validate(schema, await parseJson(request));

  const valid = await verifyPassword(body.currentPassword, user.passwordHash);
  if (!valid) {
    throw new ApiError(422, "VALIDATION_ERROR", "Password saat ini salah.", [
      { path: "currentPassword", message: "Password saat ini salah." },
    ]);
  }

  if (body.newPassword.toLowerCase() === user.email.toLowerCase()) {
    throw new ApiError(422, "VALIDATION_ERROR", "Password tidak boleh sama dengan email.", [
      { path: "newPassword", message: "Password tidak boleh sama dengan email." },
    ]);
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(body.newPassword) },
  });
  await revokeAllSessions(user.id, sessionId);

  return ok({ updated: true });
});
