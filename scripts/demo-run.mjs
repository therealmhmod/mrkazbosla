/**
 * Local demo runner for Bousla Center.
 *
 * Modes (process.argv[2]):
 *   - "start" (default, `npm run demo`): ensures demo DB exists, builds `.next-demo`
 *     if missing (or `--rebuild`), then starts Next.js on port 3100.
 *   - "build" (`npm run demo:build`): builds `.next-demo` with DEMO_MODE=1.
 *   - "dev" (`npm run demo:dev`): starts `next dev` on port 3100 with DEMO_MODE=1.
 *
 * Works with NO .env file and NO network. Explicitly blanks any external
 * database/auth variables so local .env files never trigger production guards.
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

const mode = process.argv[2] ?? "start";
const forceRebuild = process.argv.includes("--rebuild");
const port = process.env.DEMO_PORT || "3100";
const distDir = process.env.NEXT_DIST_DIR || ".next-demo";
const nextBin = resolve(process.cwd(), "node_modules/next/dist/bin/next");
const tsxBin = resolve(process.cwd(), "node_modules/tsx/dist/cli.mjs");

const demoEnv = {
  ...process.env,
  DEMO_MODE: "1",
  APP_ENV: "demo",
  NEXT_DIST_DIR: distDir,
  // Explicitly blank external DB/Auth vars so Next.js never loads them from .env.local
  DATABASE_URL: "",
  DATABASE_URL_UNPOOLED: "",
  TEST_DATABASE_URL: "",
  NEON_AUTH_BASE_URL: "",
  NEON_AUTH_COOKIE_SECRET: "",
  NEON_REALTIME_URL: "",
  NEON_REALTIME_SECRET: "",
};

function runNodeSync(args) {
  const res = spawnSync(process.execPath, args, {
    stdio: "inherit",
    env: demoEnv,
  });
  if (res.status !== 0) {
    process.exit(res.status ?? 1);
  }
}

function spawnNext(args) {
  const child = spawn(process.execPath, [nextBin, ...args], {
    stdio: "inherit",
    env: demoEnv,
  });
  const forward = (signal) => {
    if (!child.killed) child.kill(signal);
  };
  process.on("SIGINT", () => forward("SIGINT"));
  process.on("SIGTERM", () => forward("SIGTERM"));
  child.on("exit", (code) => process.exit(code ?? 0));
}

// Ensure JSON seed files exist
if (!existsSync(resolve(process.cwd(), "data/demo/clients.json"))) {
  console.log("[demo] Generating data/demo/*.json...");
  runNodeSync([tsxBin, "scripts/demo-seed.ts"]);
}

// Ensure embedded PGlite runtime exists
if (!existsSync(resolve(process.cwd(), "data/demo/.runtime/pgdata"))) {
  console.log("[demo] Building embedded PGlite database from data/demo/*.json...");
  runNodeSync([tsxBin, "scripts/demo-reset.ts"]);
}

if (mode === "build") {
  console.log(`[demo] Building Next.js into ${distDir}...`);
  runNodeSync([nextBin, "build", "--webpack"]);
  process.exit(0);
}

if (mode === "dev") {
  console.log(`[demo] Starting Bousla Demo (dev) at http://localhost:${port}`);
  console.log("[demo] Login: demo@bousla.demo / demo1234");
  spawnNext(["dev", "-p", port]);
} else {
  const buildIdPath = resolve(process.cwd(), distDir, "BUILD_ID");
  if (forceRebuild || !existsSync(buildIdPath)) {
    console.log(`[demo] Building Next.js into ${distDir}...`);
    runNodeSync([nextBin, "build", "--webpack"]);
  }
  console.log(`[demo] Starting Bousla Demo at http://localhost:${port}`);
  console.log("[demo] Login: demo@bousla.demo / demo1234");
  spawnNext(["start", "-p", port]);
}
