import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  images: { qualities: [75, 80, 82, 85, 88] },
  async redirects() {
    return [{ source: "/", destination: "/id", permanent: false }];
  },
};

export default nextConfig;
