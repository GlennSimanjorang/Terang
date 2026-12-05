import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";

export type ErrorDetail = {
  path?: string;
  field?: string;
  message: string;
  [key: string]: unknown;
};

export class ApiError extends Error {
  status: number;
  code: string;
  details: ErrorDetail[];
  headers?: Record<string, string>;

  constructor(
    status: number,
    code: string,
    message: string,
    details: ErrorDetail[] = [],
    headers?: Record<string, string>,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
    this.headers = headers;
  }
}

type ResponseMeta = {
  locale?: string;
  preview?: boolean;
  [key: string]: unknown;
};

export function ok(data: unknown, meta: ResponseMeta = {}, status = 200) {
  const preview = meta.preview === true;
  return NextResponse.json(
    {
      success: true,
      data,
      meta: {
        ...meta,
        timestamp: new Date().toISOString(),
      },
    },
    {
      status,
      headers: preview ? { "Cache-Control": "no-store" } : undefined,
    },
  );
}

export function fail(
  status: number,
  code: string,
  message: string,
  details: ErrorDetail[] = [],
  headers?: Record<string, string>,
) {
  return NextResponse.json(
    {
      success: false,
      error: {
        code,
        message,
        details,
      },
    },
    { status, headers },
  );
}

function zodDetails(error: ZodError): ErrorDetail[] {
  return error.issues.map((issue) => ({
    path: issue.path.join("."),
    message: issue.message,
  }));
}

function prismaDetails(error: Prisma.PrismaClientKnownRequestError): ErrorDetail[] {
  if (error.code === "P2002") {
    const target = Array.isArray(error.meta?.target)
      ? error.meta.target.join(", ")
      : String(error.meta?.target ?? "field");
    return [{ field: target, message: "Nilai sudah digunakan." }];
  }
  if (error.code === "P2025") {
    return [{ message: "Data tidak ditemukan." }];
  }
  return [];
}

export function errorResponse(error: unknown) {
  if (error instanceof ApiError) {
    return fail(error.status, error.code, error.message, error.details, error.headers);
  }
  if (error instanceof ZodError) {
    return fail(422, "VALIDATION_ERROR", "Data yang dikirim tidak valid.", zodDetails(error));
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    const details = prismaDetails(error);
    if (error.code === "P2002") {
      const target = String(error.meta?.target ?? "");
      if (target.includes("email")) {
        return fail(409, "EMAIL_EXISTS", "Email sudah terdaftar.", details);
      }
      if (target.includes("slug")) {
        return fail(409, "SLUG_EXISTS", "Slug sudah digunakan.", details);
      }
      return fail(409, "CONFLICT", "Nilai sudah digunakan.", details);
    }
    if (error.code === "P2025") {
      return fail(404, "NOT_FOUND", "Data tidak ditemukan.", details);
    }
  }
  console.error("[api] unhandled error", error);
  return fail(500, "INTERNAL_ERROR", "Terjadi kesalahan pada server.");
}

export function withApi<Context>(
  handler: (request: Request, context: Context) => Promise<NextResponse> | NextResponse,
) {
  return async (request: Request, context: Context) => {
    try {
      return await handler(request, context);
    } catch (error) {
      return errorResponse(error);
    }
  };
}

export async function parseJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new ApiError(400, "INVALID_JSON", "Body request harus berupa JSON yang valid.");
  }
}

export function validate<T>(schema: ZodType<T>, value: unknown): T {
  return schema.parse(value);
}

export function asJson(value: unknown): Prisma.InputJsonValue {
  const serialized = JSON.stringify(value);
  return (serialized === undefined ? null : JSON.parse(serialized)) as Prisma.InputJsonValue;
}

export function parseLocale(value: string | null): "id" | "en" {
  if (value === "id" || value === "en") return value;
  throw new ApiError(422, "VALIDATION_ERROR", "Query locale wajib bernilai id atau en.", [
    { path: "locale", message: "Gunakan id atau en." },
  ]);
}

export function notFound(message = "Data tidak ditemukan."): never {
  throw new ApiError(404, "NOT_FOUND", message);
}

export function validationError(path: string, message: string): never {
  throw new ApiError(422, "VALIDATION_ERROR", message, [{ path, message }]);
}
