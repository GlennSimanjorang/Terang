import { z } from "zod";
import { ApiError, ok, parseJson, validate, withApi } from "@/lib/server/api";
import {
  authenticate,
  hashPassword,
  invalidatePasswordResets,
  requireActiveSession,
  revokeAllSessions,
  verifyPassword,
  withUserLock,
} from "@/lib/server/auth";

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

  const invalidPassword = () => new ApiError(422, "VALIDATION_ERROR", "Password saat ini salah.", [
    { path: "currentPassword", message: "Password saat ini salah." },
  ]);
  if (!await verifyPassword(body.currentPassword, user.passwordHash)) throw invalidPassword();

  if (body.newPassword.toLowerCase() === user.email.toLowerCase()) {
    throw new ApiError(422, "VALIDATION_ERROR", "Password tidak boleh sama dengan email.", [
      { path: "newPassword", message: "Password tidak boleh sama dengan email." },
    ]);
  }

  const passwordHash = await hashPassword(body.newPassword);
  await withUserLock(user.id, async (db) => {
    const { user: current } = await requireActiveSession(user.id, sessionId, db);
    if (current.passwordHash !== user.passwordHash) throw invalidPassword();

    await db.user.update({ where: { id: user.id }, data: { passwordHash } });
    await invalidatePasswordResets(db, user.id);
    await revokeAllSessions(db, user.id, sessionId);
  });

  return ok({ updated: true });
});
