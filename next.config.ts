import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  serverExternalPackages: ["pdfkit"],
  outputFileTracingIncludes: {
    "/api/v1/admin/invoices": ["./assets/fonts/invoice/**"],
    "/api/v1/admin/invoices/preview": ["./assets/fonts/invoice/**"],
    "/api/v1/admin/invoices/*/pdf": ["./assets/fonts/invoice/**"],
    "/api/v1/admin/invoices/\\[id\\]": ["./assets/fonts/invoice/**"],
    "/api/cms/[...path]": ["./assets/fonts/invoice/**"],
  },
  logging: { incomingRequests: { ignore: [/^\/(?:cms\/)?(?:accept-invite|reset-password)(?:[/?]|$)/, /^\/api\/preview(?:[/?]|$)/] } },
  images: { qualities: [75, 80, 82, 85, 88] },
  async redirects() {
    return [
      { source: "/", destination: "/id", permanent: false },
      { source: "/reset-password", destination: "/cms/reset-password", permanent: false },
      { source: "/accept-invite", destination: "/cms/accept-invite", permanent: false },
    ];
  },
  async rewrites() {
    return {
      // Gate even the default public/uploads directory on a committed media record.
      beforeFiles: [{ source: "/uploads/:path*", destination: "/api/media-file/:path*" }],
      afterFiles: [],
      fallback: [],
    };
  },
};

export default nextConfig;
