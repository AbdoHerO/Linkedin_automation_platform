import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), interest-cohort=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ...(process.env.NODE_ENV === "production"
    ? [
        { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
        // Self-hosting behind Nginx: disable proxy buffering so streamed (Partial Prerendering /
        // Suspense) responses reach the browser as they render. Nginx consumes this header.
        { key: "X-Accel-Buffering", value: "no" },
      ]
    : []),
];

const nextConfig: NextConfig = {
  // The Docker image (Dockerfile) sets NEXT_OUTPUT=standalone to ship only the traced server files.
  // Local `next start` and Vercel keep the default output.
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  experimental: {
    // Pasted transcripts/articles can exceed the 1 MB default. File uploads use /api/assets instead.
    serverActions: { bodySizeLimit: "4mb" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
