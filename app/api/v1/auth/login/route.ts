import { z } from "zod";
import { ApiError, ok, parseJson, validate, withApi } from "@/lib/server/api";
import {
  DUMMY_PASSWORD_HASH,
  authPayload,
  checkLoginRateLimit,
  clearLoginAttempts,
  createSession,
  recordFailedLogin,
  verifyPassword,
  withUserLock,
} from "@/lib/server/auth";
import { prisma } from "@/lib/server/db";

export const runtime = "nodejs";

const schema = z.object({
  email: z.string().trim().email("Format email tidak valid."),
  password: z.string().min(1, "Password wajib diisi."),
});

export const POST = withApi(async (request: Request) => {
  const body = validate(schema, await parseJson(request));
  const email = body.email.toLowerCase();
  checkLoginRateLimit(email);

  const user = await prisma.user.findUnique({ where: { email } });
  const valid = await verifyPassword(body.password, user?.passwordHash ?? DUMMY_PASSWORD_HASH);

  if (!user || !valid) {
    recordFailedLogin(email);
    throw new ApiError(401, "INVALID_CREDENTIALS", "Email atau password salah.");
  }

  if (user.status === "disabled") {
    throw new ApiError(403, "ACCOUNT_DISABLED", "Akun dinonaktifkan.");
  }
  if (user.status !== "active") {
    recordFailedLogin(email);
    throw new ApiError(401, "INVALID_CREDENTIALS", "Email atau password salah.");
  }

  const session = await withUserLock(user.id, async (db) => {
    const current = await db.user.findUnique({ where: { id: user.id } });
    if (current?.status === "disabled") {
      throw new ApiError(403, "ACCOUNT_DISABLED", "Akun dinonaktifkan.");
    }
    if (current?.status !== "active" || current.passwordHash !== user.passwordHash) {
      throw new ApiError(401, "INVALID_CREDENTIALS", "Email atau password salah.");
    }

    const tokens = await createSession(current, db);
    await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    return authPayload(current, tokens);
  });

  clearLoginAttempts(email);
  return ok(session);
});
