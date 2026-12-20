import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([".next/**", ".open-next/**", ".wrangler/**", "out/**", "node_modules/**", "next-env.d.ts", "cloudflare-env.d.ts", "docs/index-v3/**", "e2e/.auth/**"]),
]);

export default eslintConfig;
