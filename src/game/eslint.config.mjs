import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist/**", "dist-web/**", "node_modules/**", "playwright-report/**", "test-results/**"] },
  ...tseslint.configs.recommended,
  {
    // ADR-024: the simulation is plain TypeScript, so a whole match can run in a unit test.
    files: ["src/sim/**/*.ts"],
    rules: {
      "no-restricted-imports": ["error", { patterns: ["three", "three/*", "../render/*", "../ui/*", "../input/*", "../audio/*", "../app/*"] }],
      "no-restricted-globals": ["error", "window", "document", "navigator", "performance"],
    },
  },
);
