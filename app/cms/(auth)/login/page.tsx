import { AuthForm } from "@/components/cms/auth";
import { redirect } from "next/navigation";
import { cmsSession } from "@/lib/server/cms-session";
export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  if (await cmsSession()) redirect("/cms");
  return <AuthForm mode="login" token={(await searchParams).token} />;
}
