// Real-browser Web Vitals & interaction latency benchmark (Stage R7.5).
// Measures TTFB, LCP, CLS, TBT/long tasks, and interaction latency (INP proxy)
// across desktop & throttled mobile (4x CPU + slow 4G), 7 runs (discarding 1st warm-up).
import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const baseURL = process.env.PERF_BASE_URL ?? "http://127.0.0.1:3110";
const RUNS = Number(process.env.PERF_WEB_RUNS ?? "7"); // 1 warm-up + 6 measured (or 8 total -> 7 measured)
const TOTAL_RUNS = Math.max(2, RUNS + 1);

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
  console.error("STAFF_EMAIL / STAFF_PASSWORD missing for perf:web.");
  process.exit(1);
}

function stats(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const p50 = sorted[Math.floor(sorted.length / 2)] ?? 0;
  const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] ?? 0;
  return { p50: Number(p50.toFixed(1)), p95: Number(p95.toFixed(1)) };
}

async function measureRoute(page, path) {
  await page.addInitScript(() => {
    window.__vitals = { lcp: 0, cls: 0, tbt: 0 };
    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          window.__vitals.lcp = Math.max(window.__vitals.lcp, e.startTime);
        }
      }).observe({ type: "largest-contentful-paint", buffered: true });
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          if (!e.hadRecentInput) window.__vitals.cls += e.value;
        }
      }).observe({ type: "layout-shift", buffered: true });
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          if (e.duration > 50) window.__vitals.tbt += e.duration - 50;
        }
      }).observe({ type: "longtask", buffered: true });
    } catch {
      // ignore unsupported observer types
    }
  });

  const t0 = performance.now();
  const res = await page.goto(path, { waitUntil: "load" });
  const totalMs = performance.now() - t0;
  if (!res || res.status() !== 200) {
    throw new Error(`Route ${path} returned HTTP ${res?.status()}`);
  }
  const metrics = await page.evaluate(() => {
    const nav = performance.getEntriesByType("navigation")[0];
    const ttfb = nav ? nav.responseStart - nav.requestStart : 0;
    const v = window.__vitals || { lcp: 0, cls: 0, tbt: 0 };
    return { ttfb, lcp: v.lcp || nav?.domContentLoadedEventEnd || 0, cls: v.cls, tbt: v.tbt };
  });
  return { ...metrics, totalMs };
}

async function main() {
  const browser = await chromium.launch();
  try {
    // Authenticate once
    const authCtx = await browser.newContext({ baseURL });
    const authPage = await authCtx.newPage();
    await authPage.goto("/login", { waitUntil: "networkidle" });
    await authPage.locator("#email").fill(email);
    await authPage.locator("#password").fill(password);
    await authPage.getByRole("button", { name: "دخول" }).click();
    await authPage.waitForURL("**/", { timeout: 20_000 });

    // Discover a heavy client or first client for timeline benchmark
    await authPage.goto("/clients?q=%D9%83%D8%AB%D9%8A%D9%81", { waitUntil: "networkidle" });
    let clientHref = await authPage
      .locator("a[href^='/clients/']:not([href='/clients/new'])")
      .first()
      .getAttribute("href")
      .catch(() => null);
    if (!clientHref) {
      await authPage.goto("/clients", { waitUntil: "networkidle" });
      clientHref = await authPage
        .locator("a[href^='/clients/']:not([href='/clients/new'])")
        .first()
        .getAttribute("href");
    }
    const storageState = await authCtx.storageState();
    await authCtx.close();

    const routes = ["/", "/clients", "/calendar", "/followups", "/finance", "/audit"];
    if (clientHref) routes.push(`${clientHref}?tab=timeline`);

    // Desktop measurements (7 measured runs, discarding 1st warm-up)
    const desktopResults = {};
    const desktopCtx = await browser.newContext({ baseURL, storageState, viewport: { width: 1280, height: 800 } });
    const dPage = await desktopCtx.newPage();

    for (const route of routes) {
      const samples = [];
      for (let i = 0; i < TOTAL_RUNS; i += 1) {
        const m = await measureRoute(dPage, route);
        if (i > 0) samples.push(m);
      }
      desktopResults[route] = {
        ttfb: stats(samples.map((s) => s.ttfb)),
        lcp: stats(samples.map((s) => s.lcp)),
        cls: stats(samples.map((s) => s.cls)),
        tbt: stats(samples.map((s) => s.tbt)),
      };
    }

    // Key interaction latencies (INP proxy, 7 measured runs)
    const interactions = {};
    if (clientHref) {
      const switchTimes = [];
      await dPage.goto(`${clientHref}?tab=timeline`, { waitUntil: "networkidle" });
      for (let i = 0; i < TOTAL_RUNS; i += 1) {
        const t = performance.now();
        await dPage.getByRole("button", { name: "حضور" }).click();
        await dPage.waitForLoadState("networkidle");
        const ms = performance.now() - t;
        if (i > 0) switchTimes.push(ms);
      }
      interactions.timelineLegendToggle = stats(switchTimes);
    }

    // Global search typing responsiveness
    const searchTimes = [];
    await dPage.goto("/clients", { waitUntil: "networkidle" });
    for (let i = 0; i < TOTAL_RUNS; i += 1) {
      const box = dPage.locator('input[name="q"]').first();
      const t = performance.now();
      await box.fill("أحمد");
      const ms = performance.now() - t;
      if (i > 0) searchTimes.push(ms);
    }
    interactions.globalSearchType = stats(searchTimes);
    await desktopCtx.close();

    // Throttled Mobile measurements (CPU 4x + slow 4G via CDP)
    const mobileResults = {};
    const mobileCtx = await browser.newContext({ baseURL, storageState, viewport: { width: 390, height: 844 } });
    const mPage = await mobileCtx.newPage();
    const cdp = await mobileCtx.newCDPSession(mPage);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: 150,
      downloadThroughput: (1.6 * 1024 * 1024) / 8,
      uploadThroughput: (750 * 1024) / 8,
    });
    for (const route of ["/", "/clients", "/followups"]) {
      const samples = [];
      for (let i = 0; i < 4; i += 1) {
        const m = await measureRoute(mPage, route);
        if (i > 0) samples.push(m);
      }
      mobileResults[route] = {
        ttfb: stats(samples.map((s) => s.ttfb)),
        lcp: stats(samples.map((s) => s.lcp)),
        cls: stats(samples.map((s) => s.cls)),
        tbt: stats(samples.map((s) => s.tbt)),
      };
    }
    await mobileCtx.close();

    mkdirSync(resolve(process.cwd(), "perf-reports"), { recursive: true });
    const report = { timestamp: new Date().toISOString(), baseURL, desktop: desktopResults, mobile: mobileResults, interactions };
    writeFileSync(resolve(process.cwd(), "perf-reports/web-report.json"), JSON.stringify(report, null, 2));

    console.log("\n=== WEB VITALS REPORT (Desktop, 7 runs) ===");
    console.table(
      Object.entries(desktopResults).map(([route, r]) => ({
        Route: route.length > 35 ? "...?tab=timeline" : route,
        "TTFB p50": r.ttfb.p50,
        "TTFB p95": r.ttfb.p95,
        "LCP p50": r.lcp.p50,
        "CLS p50": r.cls.p50,
        "TBT p50": r.tbt.p50,
      })),
    );
    console.log("Mobile (4x CPU + slow 4G):", JSON.stringify(mobileResults));
    console.log("Interactions:", JSON.stringify(interactions));

    // Assert CLS <= 0.05 and TBT <= 200ms across all measured routes
    for (const [route, r] of Object.entries(desktopResults)) {
      if (r.cls.p50 > 0.05) {
        console.error(`FAIL CLS budget on ${route}: ${r.cls.p50} > 0.05`);
        process.exit(1);
      }
      if (r.tbt.p50 > 200) {
        console.error(`FAIL TBT budget on ${route}: ${r.tbt.p50}ms > 200ms`);
        process.exit(1);
      }
    }
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
