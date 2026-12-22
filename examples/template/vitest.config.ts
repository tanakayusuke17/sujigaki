import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const runtime = (p: string) => fileURLToPath(new URL(`../../runtime/typescript/src/${p}`, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@sujigaki/runtime/vitest": runtime("vitest.ts"),
      "@sujigaki/runtime": runtime("index.ts"),
    },
  },
});
