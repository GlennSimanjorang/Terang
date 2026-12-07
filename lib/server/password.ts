import { createHash } from "node:crypto";
import bcrypt from "bcryptjs";

const prefix = "bcrypt-sha256:";

function prehash(password: string) {
  // Hash the complete string before bcrypt's 72-byte boundary.
  return createHash("sha256")
    .update("terang-password-v1\0")
    .update(password, "utf16le")
    .digest("base64url");
}

export async function hashPassword(password: string) {
  return prefix + await bcrypt.hash(prehash(password), 12);
}

export async function verifyPassword(password: string, hash: string | null) {
  if (!hash) return false;
  if (hash.startsWith(prefix)) return bcrypt.compare(prehash(password), hash.slice(prefix.length));
  return bcrypt.compare(password, hash);
}
