import { join } from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": join(import.meta.dirname, "src"), "server-only": join(import.meta.dirname, "test/server-only.ts") } },
  test: { include: ["test/**/*.test.ts"] },
});
