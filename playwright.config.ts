import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig, devices } from "@playwright/test";

// Load .env.test.local without printing anything. Its values are passed to
// the app server process explicitly (they win over .env.local in Next.js),
// so Playwright always runs against the Neon `test` branch + test auth.
function loadTestEnv(): Record<string, string> {
  const env: Record<string, string> = {};
  try {
    const content = readFileSync(resolve(process.cwd(), ".env.test.local"), "utf8");
    for (const line of content.split(/\r?\n/)) {
      const match = line.match(/^([^#=\s]+)=(.*)$/);
      if (match) env[match[1]] = match[2].trim().replace(/^"|"$/g, "");
    }
  } catch {
    // CI provides real env vars instead.
  }
  return { ...env, ...(process.env.STAFF_EMAIL ? { STAFF_EMAIL: process.env.STAFF_EMAIL } : {}) };
}

const testEnv = loadTestEnv();
if (!testEnv.STAFF_EMAIL || !testEnv.STAFF_PASSWORD) {
  throw new Error(
    "STAFF_EMAIL/STAFF_PASSWORD missing (.env.test.local). See docs/ASSUMPTIONS.md (Stage 0 test staff).",
  );
}

const PORT = 3100;
const baseURL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  globalSetup: "./e2e/global-setup.ts",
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
    // Production build + start (never `next dev`) with test-branch env.
    // Reuse an already-running server only if PW_REUSE_SERVER=1.
    command: `npm run build && npm run start -- -p ${PORT}`,
    url: baseURL,
    reuseExistingServer: process.env.PW_REUSE_SERVER === "1",
    timeout: 300_000,
    env: {
      ...testEnv,
      NODE_ENV: "production",
    },
  },
});

export { baseURL };
export const hasEnvFile = existsSync(resolve(process.cwd(), ".env.test.local"));
