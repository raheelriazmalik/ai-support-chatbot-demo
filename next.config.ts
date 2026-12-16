import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  devIndicators: false, // keeps the dev badge out of demos and screen recordings
  partialPrefetching: true,
  // The vector index is read from disk at runtime; make sure it ships with the chat function.
  outputFileTracingIncludes: {
    "/api/chat": ["./data/index.json"],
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
    return [
      {
        // The embeddable widget page may be framed by client sites.
        source: "/embed",
        headers: [
          {
            key: "Content-Security-Policy",
            value: `frame-ancestors 'self' ${process.env.ALLOWED_EMBED_ORIGINS?.split(",").map((o) => o.trim()).join(" ") || "*"}`,
          },
        ],
      },
      {
        source: "/((?!embed).*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
