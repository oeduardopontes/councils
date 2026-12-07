import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // SQLite lives on disk, so the app is built for a long-running Node server
  // (Docker / Fly / a VPS) rather than a serverless platform.
  poweredByHeader: false,
  agentRules: false,
  devIndicators: false,
  experimental: {
    agentUpgrade: false,
  },
};

export default nextConfig;
