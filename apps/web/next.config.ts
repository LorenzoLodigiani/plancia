import path from "node:path";
import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

// For a container (apps/web/Dockerfile): a server that runs on its own with only the files it needs, traced from the
// root of the monorepo so that @plancia/core comes with it. Vercel and `next start` build as they always did.
const standalone = process.env.PLANCIA_STANDALONE === "1";

const config: NextConfig = {
  // @plancia/core is imported as TypeScript source, with no build.
  transpilePackages: ["@plancia/core"],
  output: standalone ? "standalone" : undefined,
  outputFileTracingRoot: standalone ? path.join(path.dirname(fileURLToPath(import.meta.url)), "../..") : undefined,
  devIndicators: false,
  poweredByHeader: false,
  // No page of Plancia is meant to be framed by another site: the admin forms would be clickable from there.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};

export default config;
