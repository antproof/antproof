import { join } from "node:path";
import type { NextConfig } from "next";

const security = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
];

const config: NextConfig = {
  output: "standalone",
  outputFileTracingRoot: join(import.meta.dirname, "../.."),
  transpilePackages: ["@antproof/db", "@antproof/engine", "@antproof/protocol"],
  outputFileTracingIncludes: { "/**/opengraph-image*": ["./assets/*"] },
  agentRules: false,
  poweredByHeader: false,
  typescript: { ignoreBuildErrors: false },
  headers: async () => [
    { source: "/:path*", headers: security },
    { source: "/((?!embed/).*)", headers: [{ key: "X-Frame-Options", value: "DENY" }] },
  ],
};

export default config;
