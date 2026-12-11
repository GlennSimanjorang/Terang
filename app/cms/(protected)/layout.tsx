import { Shell } from "@/components/cms/shell";
import { requireCmsSession } from "@/lib/server/cms-session";

export default async function ProtectedLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireCmsSession();
  return <Shell user={{ id: user.id, name: user.name, email: user.email, role: user.role, status: user.status }}>{children}</Shell>;
}
