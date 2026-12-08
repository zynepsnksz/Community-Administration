import type { NextConfig } from "next";

// cacheComponents is intentionally off: every page of this internal site
// depends on the signed-in user, so classic dynamic rendering is simpler.
const nextConfig: NextConfig = {
  // Cover photos (up to 2 MB) are sent through server actions; the default
  // limit is 1 MB.
  experimental: {
    serverActions: { bodySizeLimit: "3mb" },
  },
  // Security headers on every page (SECURITY.md): no framing (clickjacking on
  // admin buttons), no MIME sniffing, no full URLs leaked to linked sites.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
