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

// cacheComponents / partialPrefetching are off: a nonce-based CSP needs every page rendered per
// request, and prerendered static shells cannot carry a per-request nonce (NFR-05).
const nextConfig: NextConfig = {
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
