import { validationError } from "@/lib/server/api";

export function singleQueryParam(params: URLSearchParams, name: string) {
  const values = params.getAll(name);
  if (values.length > 1) validationError(name, "Parameter tidak boleh dikirim lebih dari satu kali.");
  return values[0];
}

export function positiveIntegerParam(
  params: URLSearchParams,
  name: string,
  fallback: number,
  maximum: number,
  clamp = true,
) {
  const raw = singleQueryParam(params, name);
  if (raw === null || raw === undefined) return fallback;
  if (!/^\d+$/.test(raw)) validationError(name, "Gunakan bilangan bulat positif.");
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 1) validationError(name, "Gunakan bilangan bulat positif yang aman.");
  if (!clamp && value > maximum) validationError(name, `Maksimal ${maximum}.`);
  return Math.min(value, maximum);
}

export function paginationParams(
  params: URLSearchParams,
  options: { defaultPage: number; defaultLimit: number; maxLimit: number },
) {
  const page = positiveIntegerParam(params, "page", options.defaultPage, Number.MAX_SAFE_INTEGER);
  const limit = positiveIntegerParam(params, "limit", options.defaultLimit, options.maxLimit);
  const skip = (page - 1) * limit;
  if (!Number.isSafeInteger(skip) || skip > 2_147_483_647) {
    validationError("page", "Offset halaman terlalu besar.");
  }
  return { page, limit, skip };
}
