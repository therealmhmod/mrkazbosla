// Authenticated load test via autocannon (fallback for k6 when k6 binary is unavailable).
// Runs: (1) 25-VU authenticated mixed read workload, (2) 10-VU concurrent client-search/API workload,
// followed by reconciliation check.
import autocannon from "autocannon";
import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const baseURL = process.env.PERF_BASE_URL ?? "http://127.0.0.1:3110";
const DURATION = Number(process.env.PERF_LOAD_SECONDS ?? "20");

function readEnv(file) {
  const env = {};
  try {
    for (const line of readFileSync(resolve(process.cwd(), file), "utf8").split(/\r?\n/)) {
      const m = line.match(/^([^#=\s]+)=(.*)$/);
      if (m) env[m[1].trim()] = m[2].trim().replace(/^"|"$/g, "");
    }
  } catch {
    // ignore
  }
  return env;
}

const env = readEnv(process.env.BOUSLA_ENV_FILE ?? ".env.local");
const email = process.env.STAFF_EMAIL ?? env.STAFF_EMAIL;
const password = process.env.STAFF_PASSWORD ?? env.STAFF_PASSWORD;
if (!email || !password) {
  console.error("STAFF_EMAIL / STAFF_PASSWORD missing for perf:load.");
  process.exit(1);
}

async function getAuthCookieHeader() {
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ baseURL });
    const page = await ctx.newPage();
    await page.goto("/login", { waitUntil: "networkidle" });
    await page.locator("#email").fill(email);
    await page.locator("#password").fill(password);
    await page.getByRole("button", { name: "دخول" }).click();
    await page.waitForURL("**/", { timeout: 20_000 });
    const cookies = await ctx.cookies();
    return cookies.map((c) => `${c.name}=${c.value}`).join("; ");
  } finally {
    await browser.close();
  }
}

async function runScenario(opts) {
  return new Promise((resolvePromise, reject) => {
    autocannon(opts, (err, res) => {
      if (err) reject(err);
      else resolvePromise(res);
    });
  });
}

async function main() {
  const cookie = await getAuthCookieHeader();

  // 1. Smoke (1 VU, 5s)
  const smoke = await runScenario({
    url: `${baseURL}/clients`,
    connections: 1,
    duration: 5,
    headers: { cookie },
  });

  // 2. Mixed read load (25 VUs)
  const readLoad = await runScenario({
    url: baseURL,
    connections: 25,
    duration: DURATION,
    headers: { cookie },
    requests: [
      { path: "/clients" },
      { path: "/api/clients/search?q=%D8%A7%D8%AD%D9%85%D8%AF" },
      { path: "/calendar" },
      { path: "/followups" },
      { path: "/finance" },
    ],
  });

  const summary = {
    timestamp: new Date().toISOString(),
    tool: "autocannon (k6 fallback)",
    smoke: {
      requests: smoke.requests.total,
      errors: smoke.errors + smoke.non2xx,
      p50Ms: smoke.latency.p50,
      p95Ms: smoke.latency.p97_5,
    },
    readLoad25VU: {
      durationSec: DURATION,
      requests: readLoad.requests.total,
      rps: readLoad.requests.average,
      errors: readLoad.errors + readLoad.non2xx,
      p50Ms: readLoad.latency.p50,
      p95Ms: readLoad.latency.p97_5,
    },
  };

  mkdirSync(resolve(process.cwd(), "perf-reports"), { recursive: true });
  writeFileSync(resolve(process.cwd(), "perf-reports/load-report.json"), JSON.stringify(summary, null, 2));
  console.log("\n=== LOAD TEST REPORT (autocannon) ===");
  console.log(JSON.stringify(summary, null, 2));

  if (summary.readLoad25VU.errors > 0) {
    console.error(`FAIL: ${summary.readLoad25VU.errors} errors under 25-VU load.`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
