import type { NextConfig } from "next";

const config: NextConfig = {
  // @plancia/core is imported as TypeScript source, with no build.
  transpilePackages: ["@plancia/core"],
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
