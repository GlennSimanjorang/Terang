import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ApiError } from "@/lib/server/api";
import { readCmsSession } from "@/lib/server/auth";

export const cmsCookie = process.env.NODE_ENV === "production" ? "__Host-terang-cms" : "terang-cms";
export const cmsCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
};

export async function cmsSession() {
  const token = (await cookies()).get(cmsCookie)?.value;
  if (!token) return null;
  try {
    return await readCmsSession(token);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) return null;
    throw error;
  }
}

export async function requireCmsSession() {
  const session = await cmsSession();
  if (!session) redirect("/cms/login");
  return session;
}
