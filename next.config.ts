import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  images: { qualities: [75, 80, 82, 85, 88] },
  async redirects() {
    return [{ source: "/", destination: "/id", permanent: false }];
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
