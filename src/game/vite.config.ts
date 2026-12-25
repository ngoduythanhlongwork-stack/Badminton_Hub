import { defineConfig } from "vitest/config";

// `base: "./"` keeps every asset path relative, so the build works both on its own and under /san-nha/.
export default defineConfig({
  base: "./",
  build: { target: "es2022", sourcemap: false },
  test: { include: ["tests/**/*.test.ts"], environment: "node" },
});
