"use client";
import { Feedback, useLanguage } from "@/components/cms/core";
export default function ErrorBoundary({ reset }: { reset: () => void }) {
  const { t } = useLanguage();
  return <main className="cms-main"><Feedback error={true} /><button onClick={reset}>{t("Coba lagi", "Try again")}</button></main>;
}
