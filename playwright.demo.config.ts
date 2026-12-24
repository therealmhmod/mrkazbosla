import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.DEMO_PORT || 3100);
const baseURL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./e2e/demo",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    viewport: { width: 1280, height: 800 },
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } },
    },
  ],
  webServer: {
    command: `node node_modules/next/dist/bin/next start -p ${PORT}`,
    url: `${baseURL}/login`,
    reuseExistingServer: process.env.PW_REUSE_SERVER === "1",
    timeout: 120_000,
    env: {
      DEMO_MODE: "1",
      APP_ENV: "demo",
      NEXT_DIST_DIR: ".next-demo",
      DEMO_PORT: String(PORT),
      DEMO_BANNER: process.env.DEMO_BANNER ?? "1",
      DATABASE_URL: "",
      DATABASE_URL_UNPOOLED: "",
      TEST_DATABASE_URL: "",
      NEON_AUTH_BASE_URL: "",
      NEON_AUTH_COOKIE_SECRET: "",
      NEON_REALTIME_URL: "",
      NEON_REALTIME_SECRET: "",
      ...(process.env.DEMO_TODAY ? { DEMO_TODAY: process.env.DEMO_TODAY } : {}),
    },
  },
});
