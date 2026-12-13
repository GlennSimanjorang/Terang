import type { User, useLanguage } from "./core";

export function roleLabel(role: User["role"], t: ReturnType<typeof useLanguage>["t"]) {
  return role === "admin" ? t("Administrator", "Administrator") : t("Editor", "Editor");
}

export function initials(name: string) {
  const words = name.trim().split(/\s+/);
  return [words[0], words.length > 1 ? words.at(-1) : undefined]
    .map(word => Array.from(word ?? "")[0] ?? "").join("").toUpperCase();
}
