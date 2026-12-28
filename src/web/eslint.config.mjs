import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  // public/ort is ONNX Runtime's own build, copied in by scripts/analysis-assets.mjs; public/huyen-thoai-san-cau is the built
  // game, copied in by scripts/copy-game.mjs.
  globalIgnores([".next/**", "out/**", "coverage/**", "playwright-report/**", "test-results/**", "next-env.d.ts", "public/ort/**", "public/huyen-thoai-san-cau/**"]),
]);
