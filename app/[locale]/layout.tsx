import type { Metadata } from "next";
import { notFound } from "next/navigation";
import "../globals.css";
import { isLocale, locales } from "@/types/i18n";

type LayoutProps = Readonly<{
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}>;

export async function generateMetadata({ params }: LayoutProps): Promise<Metadata> {
  const { locale } = await params;
  const id = locale === "id";
  return {
  title: id ? "TERANG | Event Organizer & Produksi Acara di Jakarta" : "TERANG | Event Management & Production in Jakarta",
  description: id ? "TERANG menangani konsep, manajemen acara, dan produksi teknis untuk acara di Jakarta dan seluruh Indonesia." : "TERANG delivers event concepts, event management, and technical production in Jakarta and across Indonesia.",
  openGraph: { title: "TERANG", description: id ? "Konsep, manajemen acara, dan produksi teknis di Jakarta." : "Event concepts, management, and technical production in Jakarta.", locale: id ? "id_ID" : "en_US", type: "website" },
  alternates: {
    languages: {
      en: "/en",
      id: "/id",
    },
  },
  };
}

export const dynamicParams = false;

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({ children, params }: LayoutProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  return (
    <html lang={locale}>
      <body>{children}</body>
    </html>
  );
}
