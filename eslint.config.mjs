import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import { NO_HARD_CODED_TEXT, TEXTS_IN_CODE } from "./src/i18n/hard-coded-texts.mjs";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "src/generated/**",
    ".understand-anything/**",
    // Local, git-ignored tool/skill scripts: not project code, only noise in the lint report.
    ".claude/**",
    "coverage/**",
  ]),
  {
    rules: {
      // Les apostrophes et guillemets français dans le JSX sont intentionnels
      "react/no-unescaped-entities": "off",
    },
  },
  {
    // A name starting with « _ » is unused on purpose: an ignored argument, or a field left out.
    files: ["**/*.ts", "**/*.tsx"],
    rules: {
      "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", destructuredArrayIgnorePattern: "^_" }],
    },
  },
  {
    // Texts come from the catalogue (#1981), but in the files listed with their reason.
    files: ["src/**/*.ts", "src/**/*.tsx"],
    ignores: ["**/__tests__/**", "**/__integration__/**", "**/*.test.*", ...Object.values(TEXTS_IN_CODE).flat().map((file) => file.replace(/[\\[\]]/g, "\\$&"))],
    rules: { "no-restricted-syntax": ["error", ...NO_HARD_CODED_TEXT] },
  },
  {
    // Tenant isolation (#268): admin code reaches the DB through the org-scoped client (`db`
    // from requireOrgSession()/getOrgContext(), see src/lib/prisma-org.ts), never the raw one.
    // A file that really needs it (non-tenant models, deliberately cross-tenant checks) disables
    // this rule on its import line with the reason.
    files: ["src/app/api/admin/**", "src/app/admin/**"],
    rules: {
      "no-restricted-imports": ["error", {
        paths: [{
          name: "@/lib/prisma",
          message: "Use the org-scoped `db` from requireOrgSession()/getOrgContext() (src/lib/prisma-org.ts). If this file truly needs the raw client, disable this rule on the import with the reason.",
        }],
      }],
    },
  },
]);

export default eslintConfig;
