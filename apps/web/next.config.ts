import { join } from "node:path";
import type { NextConfig } from "next";

const security = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
];

const policy = (extra: string, ancestors: string) => ({
  key: "Content-Security-Policy",
  value: `default-src 'self'; script-src 'self' 'unsafe-inline'${extra}; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' https://binaries.soliditylang.org https://cdn.jsdelivr.net; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors ${ancestors}`,
});
const production = process.env.NODE_ENV === "production";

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
    ...(production
      ? [
          { source: "/((?!embed/|solc-worker).*)", headers: [policy("", "'none'")] },
          { source: "/embed/:path*", headers: [policy("", "*")] },
          // The Solidity compiler is WebAssembly loaded from a checksummed blob, inside its own worker.
          { source: "/solc-worker.js", headers: [policy(" 'unsafe-eval' blob:", "'none'")] },
        ]
      : []),
  ],
};

export default config;
