import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Allow intentionally unused variables/args when prefixed with "_".
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrorsIgnorePattern: "^_" }],
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Third-party reference repositories (unmodified submodules) and generated code.
    "vendor/**",
    "**/vendor/**",
    "src/generated/**",
    "coverage/**",
    "playwright-report/**",
    "test-results/**",
    ".local-db/**",
    ".trigger/**",
  ]),
]);

export default eslintConfig;
