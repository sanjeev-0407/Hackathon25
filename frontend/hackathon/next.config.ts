import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // Turbopack is the default in Next.js 16
  // Add empty turbopack config to silence the warning
  turbopack: {},
};

export default nextConfig;
