import { fileURLToPath } from "node:url";
import { defineConfig, defineProject } from "vitest/config";

const alias = {
  "@": fileURLToPath(new URL("./src", import.meta.url)),
  // `server-only` throws outside RSC environments; stub it for Vitest.
  "server-only": fileURLToPath(new URL("./tests/stubs/server-only.ts", import.meta.url)),
  "next/headers": fileURLToPath(new URL("./tests/stubs/next-headers.ts", import.meta.url)),
};

export default defineConfig({
  resolve: { alias },
  test: {
    projects: [
      defineProject({
        resolve: { alias },
        test: {
          name: "unit",
          include: ["tests/unit/**/*.test.ts"],
          environment: "node",
        },
      }),
      defineProject({
        resolve: { alias },
        test: {
          name: "db",
          include: ["tests/db/**/*.test.ts"],
          environment: "node",
          testTimeout: 30_000,
          globalSetup: ["tests/db/global-setup.ts"],
        },
      }),
      defineProject({
        resolve: { alias },
        test: {
          name: "security",
          include: ["tests/security/**/*.test.ts"],
          environment: "node",
        },
      }),
    ],
  },
});
