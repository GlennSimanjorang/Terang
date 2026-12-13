import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { SignJWT, jwtVerify, type JWTPayload } from "jose";
import type { Prisma, User } from "@prisma/client";
import { prisma } from "@/lib/server/db";
import { ApiError } from "@/lib/server/api";

export { hashPassword, verifyPassword } from "@/lib/server/password";

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
export const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const RESET_TOKEN_TTL_MS = 60 * 60 * 1000;

export type PublicUser = {
  id: string;
  name: string;
  email: string;
  role: "admin" | "editor";
  status: "active" | "invited" | "disabled";
  lastLoginAt: Date | null;
  createdAt: Date;
};

export type AuthContext = {
  user: User;
  sessionId: string;
};

const encoder = new TextEncoder();

const PLACEHOLDER_SECRETS = [
  "terang-development-secret-change-me",
  "ganti-dengan-secret-acak-minimal-32-karakter",
  "dev-auth-secret-change-me-please-32-bytes",
  "change-me",
  "changeme",
  "secret",
  "password",
];

function getSecret() {
  const secret = process.env.AUTH_SECRET;

  if (!secret || secret.trim().length < 32) {
    throw new Error("AUTH_SECRET wajib diisi dan minimal 32 karakter.");
  }
  if (
    PLACEHOLDER_SECRETS.includes(secret.trim().toLowerCase()) ||
    /change[-_ ]?me|ganti[-_ ]|placeholder|example|^dev[-_]|^test[-_]/i.test(secret)
  ) {
    throw new Error("AUTH_SECRET masih memakai nilai placeholder. Ganti dengan nilai acak.");
  }
  return encoder.encode(secret);
}

// Hash valid dengan cost yang sama seperti password asli, dipakai agar login
// untuk email yang tidak terdaftar tetap memakan waktu bcrypt yang setara.
export const DUMMY_PASSWORD_HASH =
  "$2b$12$3qt3UzYGTR7VR0BdNnY0T.tjxsgo/UJy.3Uc02lvMLINT382JHeE.";

export function publicUser(user: Pick<User, "id" | "name" | "email" | "role" | "status" | "lastLoginAt" | "createdAt">): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
  };
}

export function createOpaqueToken() {
  return randomBytes(48).toString("base64url");
}

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function constantTimeEqual(first: string, second: string) {
  const a = Buffer.from(first);
  const b = Buffer.from(second);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function signAccessToken(user: User, sessionId: string) {
  return new SignJWT({
    sub: user.id,
    role: user.role,
    sid: sessionId,
    type: "access",
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuedAt()
    .setExpirationTime(`${ACCESS_TOKEN_TTL_SECONDS}s`)
    .sign(getSecret());
}

export async function signCmsSession(context: AuthContext) {
  return new SignJWT({ sid: context.sessionId })
    .setSubject(context.user.id)
    .setAudience("terang-cms")
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime("7d")
    .sign(getSecret());
}

export async function readCmsSession(token: string): Promise<AuthContext> {
  const { payload } = await jwtVerify(token, getSecret(), {
    algorithms: ["HS256"],
    audience: "terang-cms",
    requiredClaims: ["exp", "sub"],
  }).catch(() => {
    throw new ApiError(401, "UNAUTHORIZED", "Sesi tidak valid.");
  });
  if (typeof payload.sub !== "string" || typeof payload.sid !== "string") {
    throw new ApiError(401, "UNAUTHORIZED", "Sesi tidak valid.");
  }
  return requireActiveSession(payload.sub, payload.sid);
}

async function decodeToken(token: string) {
  try {
    const { payload } = await jwtVerify(token, getSecret(), { algorithms: ["HS256"], requiredClaims: ["exp"] });
    return payload;
  } catch {
    throw new ApiError(401, "UNAUTHORIZED", "Access token tidak valid atau kedaluwarsa.");
  }
}

export async function createSession(user: User, db: Prisma.TransactionClient) {
  const refreshToken = createOpaqueToken();
  const session = await db.session.create({
    data: {
      userId: user.id,
      refreshTokenHash: hashToken(refreshToken),
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
    },
  });

  const accessToken = await signAccessToken(user, session.id);

  return {
    accessToken,
    refreshToken,
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
    sessionId: session.id,
  };
}

export function authPayload(user: User, tokens: Awaited<ReturnType<typeof createSession>>) {
  return {
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    expiresIn: tokens.expiresIn,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    },
  };
}

function bearerToken(request: Request) {
  const header = request.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) return null;
  const token = header.slice(7).trim();
  return token || null;
}

export async function readAccessIdentity(request: Request) {
  const token = bearerToken(request);
  if (!token) {
    throw new ApiError(401, "UNAUTHORIZED", "Access token wajib dikirim.");
  }

  const payload = await decodeToken(token);
  if (payload.type !== "access" || typeof payload.sub !== "string" || typeof payload.sid !== "string") {
    throw new ApiError(401, "UNAUTHORIZED", "Access token tidak valid.");
  }

  return { userId: payload.sub, sessionId: payload.sid };
}

export async function requireActiveSession(
  userId: string,
  sessionId: string,
  db: Prisma.TransactionClient = prisma,
): Promise<AuthContext> {
  const session = await db.session.findUnique({
    where: { id: sessionId },
    include: { user: true },
  });

  if (!session || session.userId !== userId) {
    throw new ApiError(401, "UNAUTHORIZED", "Sesi tidak aktif. Silakan login kembali.");
  }
  if (session.revokedAt) {
    throw new ApiError(401, "UNAUTHORIZED", "Sesi sudah dicabut. Silakan login kembali.");
  }
  if (session.expiresAt.getTime() <= Date.now()) {
    throw new ApiError(401, "UNAUTHORIZED", "Sesi sudah kedaluwarsa. Silakan login kembali.");
  }
  if (session.user.status === "disabled") {
    throw new ApiError(403, "ACCOUNT_DISABLED", "Akun dinonaktifkan.");
  }
  if (session.user.status !== "active") {
    throw new ApiError(401, "UNAUTHORIZED", "Akun belum aktif.");
  }

  return { user: session.user, sessionId: session.id };
}

export async function authenticate(request: Request): Promise<AuthContext> {
  const { userId, sessionId } = await readAccessIdentity(request);
  return requireActiveSession(userId, sessionId);
}

export async function requireRole(request: Request, roles: Array<"admin" | "editor">) {
  const context = await authenticate(request);
  if (!roles.includes(context.user.role)) {
    throw new ApiError(403, "FORBIDDEN", "Peran Anda tidak punya izin untuk aksi ini.");
  }
  return context;
}

export async function requireActiveAdmin(userId: string, sessionId: string, db: Prisma.TransactionClient) {
  const { user } = await requireActiveSession(userId, sessionId, db);
  if (user.role !== "admin") {
    throw new ApiError(403, "FORBIDDEN", "Peran Anda tidak punya izin untuk aksi ini.");
  }
}

export async function lockUsers(db: Prisma.TransactionClient, ...userIds: string[]) {
  await db.$queryRaw`
    SELECT "id" FROM "User" WHERE "id" = ANY(${userIds}::text[])
    ORDER BY "id" FOR UPDATE
  `;
}

export function withUserLock<Result>(userId: string, run: (db: Prisma.TransactionClient) => Promise<Result>) {
  return prisma.$transaction(async (db) => {
    await lockUsers(db, userId);
    return run(db);
  }, { isolationLevel: "ReadCommitted" });
}

export async function revokeSessionFamily(db: Prisma.TransactionClient, userId: string, sessionId: string) {
  // Every predecessor was revoked when it rotated. Only this member and its successors can still matter.
  await db.$executeRaw`
    WITH RECURSIVE family(id) AS (
      SELECT "id" FROM "Session" WHERE "id" = ${sessionId} AND "userId" = ${userId}
      UNION
      SELECT successor."id" FROM family
      JOIN "Session" AS predecessor ON predecessor."id" = family.id
      JOIN "Session" AS successor ON successor."id" = predecessor."replacedBySessionId"
      WHERE successor."userId" = ${userId}
    )
    UPDATE "Session" SET "revokedAt" = ${new Date()}
    WHERE "id" IN (SELECT id FROM family) AND "revokedAt" IS NULL
  `;
}

export async function revokeAllSessions(db: Prisma.TransactionClient, userId: string, exceptSessionId?: string) {
  await db.session.updateMany({
    where: {
      userId,
      revokedAt: null,
      ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}),
    },
    data: { revokedAt: new Date() },
  });
}

export async function invalidatePasswordResets(db: Prisma.TransactionClient, userId: string) {
  await db.passwordResetToken.updateMany({
    where: { userId, usedAt: null },
    data: { usedAt: new Date() },
  });
}

export async function signPreviewToken(locale: "id" | "en") {
  const token = await new SignJWT({ type: "preview", locale })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuedAt()
    .setExpirationTime("15m")
    .sign(getSecret());

  return {
    token,
    expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
  };
}

export async function verifyPreviewToken(token: string, expectedLocale?: "id" | "en") {
  try {
    const { payload } = await jwtVerify(token, getSecret());
    if (payload.type !== "preview" || typeof payload.locale !== "string") {
      return null;
    }
    if (payload.locale !== "id" && payload.locale !== "en") return null;
    if (expectedLocale && payload.locale !== expectedLocale) return null;
    return payload as JWTPayload & { locale: "id" | "en" };
  } catch {
    return null;
  }
}

export async function readPreview(request: Request, locale: "id" | "en") {
  const token = request.headers.get("x-preview-token");
  if (!token) return null;
  const payload = await verifyPreviewToken(token, locale);
  if (!payload) {
    throw new ApiError(401, "INVALID_PREVIEW_TOKEN", "Token preview tidak valid atau kedaluwarsa.");
  }
  return payload;
}

type Attempt = { count: number; firstAt: number; blockedUntil?: number };

const loginAttempts = new Map<string, Attempt>();
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;

function attemptKey(email: string) {
  return email.trim().toLowerCase();
}

export function checkLoginRateLimit(email: string) {
  const key = attemptKey(email);
  const now = Date.now();
  const attempt = loginAttempts.get(key);
  if (!attempt) return;

  if (attempt.blockedUntil && attempt.blockedUntil > now) {
    const retryAfter = Math.ceil((attempt.blockedUntil - now) / 1000);
    throw new ApiError(
      429,
      "TOO_MANY_ATTEMPTS",
      "Terlalu banyak percobaan login. Coba lagi nanti.",
      [],
      { "Retry-After": String(retryAfter) },
    );
  }

  if (now - attempt.firstAt > WINDOW_MS) {
    loginAttempts.delete(key);
  }
}

export function recordFailedLogin(email: string) {
  const key = attemptKey(email);
  const now = Date.now();
  const current = loginAttempts.get(key);

  if (!current || now - current.firstAt > WINDOW_MS) {
    loginAttempts.set(key, { count: 1, firstAt: now });
    return;
  }

  current.count += 1;
  if (current.count >= MAX_ATTEMPTS) {
    current.blockedUntil = now + WINDOW_MS;
  }
}

export function clearLoginAttempts(email: string) {
  loginAttempts.delete(attemptKey(email));
}
