import type { NextConfig } from "next";
import { securityHeaders } from "./src/lib/security/headers";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Host photos (2 MB at most) travel through a server action, so its default 1 MB body limit is raised.
  experimental: { serverActions: { bodySizeLimit: "3mb" } },
  // Host photos are stored in a public Vercel Blob store.
  // Google sign-in profile photos come from lh3.googleusercontent.com.
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "*.public.blob.vercel-storage.com" },
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
    ],
  },
  // Security headers on every path (spec 017). HSTS only on the production deployment; the CSP is report-only until CSP_ENFORCE=true.
  async headers() {
    const headers = securityHeaders({ production: process.env.VERCEL_ENV === "production", enforceCsp: process.env.CSP_ENFORCE === "true" });
    return [{ source: "/:path*", headers }];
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
