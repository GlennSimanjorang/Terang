import { AuthForm } from "@/components/cms/auth";

export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string }> }) {

  return <AuthForm mode="accept-invite" token={(await searchParams).token} />;
}
