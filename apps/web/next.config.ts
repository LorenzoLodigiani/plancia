import type { NextConfig } from "next";

const config: NextConfig = {
  // @plancia/core si importa come sorgente TypeScript, senza build.
  transpilePackages: ["@plancia/core"],
  devIndicators: false,
};

export default config;
