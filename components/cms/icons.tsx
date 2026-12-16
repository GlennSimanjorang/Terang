import type { Module } from "./core";

export const moduleIcons: Record<Module, string> = { overview: "M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z", content: "M5 3h14v18H5zm3 5h8m-8 4h8m-8 4h5", services: "M3 8h18v12H3zm5 0V4h8v4", projects: "M3 6h7l2 3h9v11H3z", gallery: "M3 4h18v16H3zm1 13 5-5 4 4 3-3 4 4", clients: "M4 21v-3c0-4 16-4 16 0v3M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8", testimonials: "M3 4h18v13H9l-6 4z", media: "M7 3h13v13H7zM4 7v14h13", seo: "M15 15l6 6M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14", invoices: "M6 3h12v18l-3-2-3 2-3-2-3 2V3zm3 5h6m-6 4h6m-6 4h4", settings: "M4 6h16M4 12h16M4 18h16M8 4v4m8 2v4m-6 2v4", users: "M3 20v-3c0-4 11-4 11 0v3m3-6c3 0 4 2 4 4v2M9 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8", account: "M4 21v-3c0-4 16-4 16 0v3M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8" };
export const externalIcon = "M13 4h7v7m0-7-9 9m8 0v7H4V5h7";

export function Icon({ path, size = 20 }: { path: string; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path} /></svg>;
}

export const arrowRightIcon = "M4 12h15m-6-6 6 6-6 6";
export const eyeIcon = "M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0z";
export const eyeOffIcon = "M3 3l18 18M10 5a12 12 0 0 1 2 0c6 0 10 7 10 7a17 17 0 0 1-3 4M6 6a17 17 0 0 0-4 6s4 7 10 7a11 11 0 0 0 5-1m-7-8a3 3 0 0 0 4 4";
