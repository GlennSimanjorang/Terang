export type SeedAdmin = { email: string; password: string; name: string };

const rejectedPasswords = new Set([
  "terangadmin2026!",
  "password",
  "password123!",
  "changeme",
  "change-me",
  "admin",
  "admin123456789",
]);

export function seedAdminConfiguration(
  env: NodeJS.ProcessEnv,
  hasActiveAdmin: boolean,
): SeedAdmin | null {
  if (hasActiveAdmin) return null;
  const email = env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const password = env.SEED_ADMIN_PASSWORD;
  const name = env.SEED_ADMIN_NAME?.trim() || "TERANG Admin";

  if (!email || !email.includes("@")) {
    throw new Error("SEED_ADMIN_EMAIL wajib diisi dengan email yang valid saat membuat admin pertama.");
  }
  if (!password || password.length < 12 || password.length > 128) {
    throw new Error("SEED_ADMIN_PASSWORD wajib diisi, minimal 12 dan maksimal 128 karakter.");
  }
  if (
    rejectedPasswords.has(password.toLowerCase()) ||
    /change[-_ ]?me|ganti[-_ ]|placeholder|example|default/i.test(password)
  ) {
    throw new Error("SEED_ADMIN_PASSWORD masih memakai nilai default/placeholder. Gunakan password acak yang kuat.");
  }
  if (password.toLowerCase() === email) {
    throw new Error("SEED_ADMIN_PASSWORD tidak boleh sama dengan email.");
  }
  return { email, password, name };
}
