import { AuthForm } from "@/components/cms/auth";

export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const { token } = await searchParams;
  return <AuthForm mode="reset-password" token={typeof token === "string" ? token : undefined} />;
}
