/**
 * Starts the built demo Next.js server on port 3100, waits for /login to be
 * ready, runs Playwright with PW_REUSE_SERVER=1, and cleanly tears down the
 * server afterward (avoids Windows webServer teardown hangs).
 */
import { spawn, spawnSync } from "node:child_process";
import { resolve } from "node:path";

const port = process.env.DEMO_PORT || "3100";
const baseUrl = `http://localhost:${port}`;
const nextBin = resolve(process.cwd(), "node_modules/next/dist/bin/next");
const pwBin = resolve(process.cwd(), "node_modules/@playwright/test/cli.js");
const extraArgs = process.argv.slice(2);

const demoEnv = {
  ...process.env,
  DEMO_MODE: "1",
  APP_ENV: "demo",
  NEXT_DIST_DIR: ".next-demo",
  DEMO_PORT: port,
  DEMO_BANNER: process.env.DEMO_BANNER ?? "1",
  DATABASE_URL: "",
  DATABASE_URL_UNPOOLED: "",
  TEST_DATABASE_URL: "",
  NEON_AUTH_BASE_URL: "",
  NEON_AUTH_COOKIE_SECRET: "",
  NEON_REALTIME_URL: "",
  NEON_REALTIME_SECRET: "",
};

async function waitForReady(url, timeoutMs = 45_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.status === 200) return;
    } catch {
      // still booting
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Demo server did not become ready at ${url} within ${timeoutMs}ms`);
}

const server = spawn(process.execPath, [nextBin, "start", "-p", port], {
  stdio: "ignore",
  env: demoEnv,
});

let exitCode = 1;
try {
  await waitForReady(`${baseUrl}/login`);
  const res = spawnSync(
    process.execPath,
    [pwBin, "test", "--config=playwright.demo.config.ts", ...extraArgs],
    {
      stdio: "inherit",
      env: { ...demoEnv, PW_REUSE_SERVER: "1" },
    },
  );
  exitCode = res.status ?? 1;
} finally {
  server.kill("SIGKILL");
}

process.exit(exitCode);
