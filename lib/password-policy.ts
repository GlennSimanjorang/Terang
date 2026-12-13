export const passwordMin = 6;
export const passwordMax = 64;

export function passwordLength(password: string) {
  return Array.from(password).length;
}
