import type { NextConfig } from "next";

const config: NextConfig = {
  // @plancia/core is imported as TypeScript source, with no build.
  transpilePackages: ["@plancia/core"],
  devIndicators: false,
};

export default config;
