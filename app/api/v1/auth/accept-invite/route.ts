import { z } from "zod";
import { ApiError, ok, parseJson, validate, withApi } from "@/lib/server/api";
import { authPayload, createSession, hashPassword, hashToken, revokeAllSessions } from "@/lib/server/auth";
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

  if (!user || !user.inviteExpiresAt || user.inviteExpiresAt.getTime() <= Date.now()) {
    throw new ApiError(400, "INVALID_TOKEN", "Token undangan tidak valid, kedaluwarsa, atau sudah dipakai.");
  }

  if (body.password.toLowerCase() === user.email.toLowerCase()) {
    throw new ApiError(422, "VALIDATION_ERROR", "Password tidak boleh sama dengan email.", [
      { path: "password", message: "Password tidak boleh sama dengan email." },
    ]);
  }

  const passwordHash = await hashPassword(body.password);
  const activated = await prisma.user.updateMany({
    where: { id: user.id, inviteTokenHash: inviteHash, status: "invited" },
    data: {
      passwordHash,
      status: "active",
      inviteTokenHash: null,
      inviteExpiresAt: null,
      lastLoginAt: new Date(),
    },
  });

  if (activated.count === 0) {
    throw new ApiError(400, "INVALID_TOKEN", "Token undangan sudah dipakai.");
  }

  await revokeAllSessions(user.id);
  const activatedUser = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
  const tokens = await createSession(activatedUser);

  return ok(authPayload(activatedUser, tokens));
});
