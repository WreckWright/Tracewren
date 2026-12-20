import type { NextConfig } from "next";

function resolveApiDestination(): string {
  const configured = process.env.API_URL?.trim();
  if (!configured) {
    return "http://127.0.0.1:3001/api/:path*";
  }
  if (configured.includes(":path*")) {
    return configured;
  }
  const normalized = configured.replace(/\/+$/, "").replace(/\/api$/, "");
  return `${normalized}/api/:path*`;
}

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: resolveApiDestination(),
      },
    ];
  },
};

export default nextConfig;
