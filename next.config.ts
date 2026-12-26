import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["argon2", "sharp"],
  images: { unoptimized: false },
};

export default nextConfig;
