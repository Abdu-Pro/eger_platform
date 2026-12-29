import type { NextConfig } from "next";
const config: NextConfig = {
  poweredByHeader: false,
  skipProxyUrlNormalize: true, // Bind signed owner proof to the original RSC request URL.
  devIndicators: false,
  turbopack: { root: process.cwd() },
  experimental: { cpus: 2 },
};
export default config;
