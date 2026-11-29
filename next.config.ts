import type { NextConfig } from "next";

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
