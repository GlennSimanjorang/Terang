import { z } from "zod";
import { passwordLength, passwordMax, passwordMin } from "@/lib/password-policy";
import { ApiError } from "@/lib/server/api";

export const newPassword = z.string().refine(value => {
  const length = passwordLength(value);
  return length >= passwordMin && length <= passwordMax;
}, `Kata sandi harus memiliki ${passwordMin}–${passwordMax} karakter.`);

export function requirePasswordDistinctFromEmail(password: string, email: string, path: string) {
  if (password.toLowerCase() === email.toLowerCase()) {
    const message = "Kata sandi tidak boleh sama dengan email.";
    throw new ApiError(422, "VALIDATION_ERROR", message, [{ path, message }]);
  }
}
