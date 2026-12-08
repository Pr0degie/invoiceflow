import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // eslint-plugin-react-hooks 7 folds the React Compiler diagnostics into
    // its recommended preset. The project does not use the compiler, and the
    // previous setup (plugin 5.x) enforced exactly rules-of-hooks (error) and
    // exhaustive-deps (warn). Those two stay on; the compiler rules stay off
    // until adopting them is a decision of its own.
    rules: {
      "react-hooks/static-components": "off",
      "react-hooks/use-memo": "off",
      "react-hooks/preserve-manual-memoization": "off",
      "react-hooks/incompatible-library": "off",
      "react-hooks/immutability": "off",
      "react-hooks/globals": "off",
      "react-hooks/refs": "off",
      "react-hooks/set-state-in-effect": "off",
      "react-hooks/error-boundaries": "off",
      "react-hooks/purity": "off",
      "react-hooks/set-state-in-render": "off",
      "react-hooks/unsupported-syntax": "off",
      "react-hooks/config": "off",
      "react-hooks/gating": "off",
    },
  },
  {
    // eslint-config-next 16 downgrades these two to warnings. They were
    // errors under 15.1 (typescript-eslint recommended) and failed CI; keep
    // it that way.
    files: ["**/*.ts", "**/*.tsx"],
    rules: {
      "@typescript-eslint/no-unused-vars": "error",
      "@typescript-eslint/no-unused-expressions": "error",
    },
  },
  globalIgnores([
    // Defaults of eslint-config-next, repeated because globalIgnores
    // documents the full list in one place.
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Separate package with its own tsconfig and CI job; never linted from
    // the root.
    "mcp/**",
  ]),
]);

export default eslintConfig;
