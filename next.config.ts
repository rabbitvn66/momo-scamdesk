import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  experimental: {
    // Cho phép xử lý sau response nếu dùng serverless
  },
};

export default nextConfig;
