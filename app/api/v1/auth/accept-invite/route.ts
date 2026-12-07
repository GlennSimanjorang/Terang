import { z } from "zod";
import { ApiError, ok, parseJson, validate, withApi } from "@/lib/server/api";
import { authPayload, createSession, hashPassword, hashToken, revokeAllSessions, withUserLock } from "@/lib/server/auth";
import { prisma } from "@/lib/server/db";

export const runtime = "nodejs";

const schema = z.object({
  token: z.string().min(1, "Token undangan wajib dikirim."),
  password: z
    .string()
    .min(12, "Password minimal 12 karakter.")
    .max(128, "Password maksimal 128 karakter."),
});

export const POST = withApi(async (request: Request) => {
  const body = validate(schema, await parseJson(request));
  const inviteHash = hashToken(body.token);
  const user = await prisma.user.findFirst({
    where: {
      inviteTokenHash: inviteHash,
      status: "invited",
    },
  });

  const invalidToken = () => new ApiError(400, "INVALID_TOKEN", "Token undangan tidak valid, kedaluwarsa, atau sudah dipakai.");
  if (!user?.inviteExpiresAt || user.inviteExpiresAt <= new Date()) throw invalidToken();

  if (body.password.toLowerCase() === user.email.toLowerCase()) {
    throw new ApiError(422, "VALIDATION_ERROR", "Password tidak boleh sama dengan email.", [
      { path: "password", message: "Password tidak boleh sama dengan email." },
    ]);
  }

  const passwordHash = await hashPassword(body.password);
  const result = await withUserLock(user.id, async (db) => {
    const now = new Date();
    const [activated] = await db.user.updateManyAndReturn({
      where: { id: user.id, inviteTokenHash: inviteHash, status: "invited", inviteExpiresAt: { gt: now } },
      data: {
        passwordHash,
        status: "active",
        inviteTokenHash: null,
        inviteExpiresAt: null,
        lastLoginAt: now,
      },
    });
    if (!activated) throw invalidToken();

    await revokeAllSessions(db, user.id);
    return authPayload(activated, await createSession(activated, db));
  });

  return ok(result);
});
