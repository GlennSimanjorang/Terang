import type { ReactNode } from "react";
import { AuthLayout } from "@/components/cms/auth-layout";
import "./auth.css";

export default function Layout({ children }: { children: ReactNode }) {
  return <AuthLayout>{children}</AuthLayout>;
}
