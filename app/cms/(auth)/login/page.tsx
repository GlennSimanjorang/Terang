import { AuthForm } from "@/components/cms/auth";
import { redirect } from "next/navigation";
import { cmsSession } from "@/lib/server/cms-session";
export default async function Page({ searchParams }: { searchParams: Promise<{ reset?: string }> }) {
  if (await cmsSession()) redirect("/cms");
  return <AuthForm mode="login" passwordReset={(await searchParams).reset === "success"} />;
}
