import { build } from "esbuild";

await build({
  entryPoints: { main: "src/main.ts", "compile-child": "../../packages/engine/src/compile-child.ts" },
  outdir: "dist",
  outExtension: { ".js": ".mjs" },
  bundle: true,
  platform: "node",
  target: "node22",
  format: "esm",
  sourcemap: true,
  banner: { js: 'import { createRequire as __cr } from "node:module"; const require = __cr(import.meta.url);' },
});
