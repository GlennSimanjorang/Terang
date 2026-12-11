import { AuthForm } from "@/components/cms/auth";

export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string }> }) {

  return <AuthForm mode="forgot-password" token={(await searchParams).token} />;
}
