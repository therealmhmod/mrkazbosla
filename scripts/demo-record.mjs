/**
 * Stage D7: Record a clean 1920x1080 video (.webm) + key screenshots of the
 * Bousla Center demo walkthrough into `demo-output/` (gitignored).
 *
 * Usage: npm run demo:record
 */
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, renameSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "@playwright/test";

const port = process.env.DEMO_PORT || "3100";
const baseUrl = `http://127.0.0.1:${port}`;
const outDir = resolve(process.cwd(), "demo-output");
const shotsDir = resolve(outDir, "screenshots-1920");
mkdirSync(shotsDir, { recursive: true });

const nextBin = resolve(process.cwd(), "node_modules/next/dist/bin/next");
const tsxBin = resolve(process.cwd(), "node_modules/tsx/dist/cli.mjs");

const demoEnv = {
  ...process.env,
  DEMO_MODE: "1",
  APP_ENV: "demo",
  NEXT_DIST_DIR: ".next-demo",
  DEMO_PORT: port,
  DEMO_BANNER: process.env.DEMO_BANNER ?? "0",
  DATABASE_URL: "",
  DATABASE_URL_UNPOOLED: "",
  TEST_DATABASE_URL: "",
  NEON_AUTH_BASE_URL: "",
  NEON_AUTH_COOKIE_SECRET: "",
  NEON_REALTIME_URL: "",
  NEON_REALTIME_SECRET: "",
};

// Reset demo DB cleanly before recording
const resetRes = spawnSync(process.execPath, [tsxBin, "scripts/demo-reset.ts"], {
  stdio: "inherit",
  env: demoEnv,
});
if (resetRes.status !== 0) process.exit(resetRes.status ?? 1);

async function waitForReady(url, timeoutMs = 45_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.status === 200) return;
    } catch {
      // booting
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Demo server not ready at ${url}`);
}

const server = spawn(process.execPath, [nextBin, "start", "-p", port], {
  stdio: ["ignore", "ignore", "inherit"],
  env: demoEnv,
});

const pause = (ms = 1400) => new Promise((r) => setTimeout(r, ms));

try {
  await waitForReady(`${baseUrl}/login`);
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    recordVideo: { dir: outDir, size: { width: 1920, height: 1080 } },
  });
  const page = await context.newPage();

  // 1. Login
  await page.goto(`${baseUrl}/login`, { waitUntil: "networkidle" });
  await pause(1200);
  await page.screenshot({ path: resolve(shotsDir, "01-login.png") });
  await page.getByRole("button", { name: "تعبئة البيانات تلقائيًا" }).click();
  await pause(700);
  await page.getByRole("button", { name: "دخول" }).click();
  await page.waitForURL("**/");
  await pause(1600);
  await page.screenshot({ path: resolve(shotsDir, "02-dashboard.png") });

  // 2. Calendar (Day & Week)
  await page.goto(`${baseUrl}/calendar?view=day`, { waitUntil: "networkidle" });
  await pause(1500);
  await page.screenshot({ path: resolve(shotsDir, "03-calendar-day.png") });
  await page.goto(`${baseUrl}/calendar?view=week`, { waitUntil: "networkidle" });
  await pause(1400);

  // 3. Clients & Star Client A Timeline
  await page.goto(`${baseUrl}/clients?q=%D9%83%D8%B1%D9%8A%D9%85`, { waitUntil: "networkidle" });
  await pause(1000);
  await page.getByRole("link", { name: "كريم علاء الدين" }).first().click();
  await page.waitForURL(/\/clients\/[0-9a-f-]+/);
  await pause(1200);
  await page.getByRole("link", { name: "المسار" }).click();
  await pause(1500);
  await page.screenshot({ path: resolve(shotsDir, "04-client-timeline.png") });
  const mapBtn = page.getByRole("button", { name: "الخريطة" });
  if (await mapBtn.isVisible().catch(() => false)) {
    await mapBtn.click();
    await pause(1500);
    await page.screenshot({ path: resolve(shotsDir, "05-client-mindmap.png") });
  }

  // 4. Follow-ups + WhatsApp preview
  await page.goto(`${baseUrl}/followups`, { waitUntil: "networkidle" });
  await pause(1200);
  await page.screenshot({ path: resolve(shotsDir, "06-followups.png") });
  const waLink = page.locator('a[href^="https://wa.me/"]').first();
  if (await waLink.isVisible().catch(() => false)) {
    await waLink.click();
    await pause(1500);
    await page.getByTestId("demo-contact-preview").getByRole("button", { name: "إغلاق" }).click();
  }

  // 5. Specialists & Statement
  await page.goto(`${baseUrl}/specialists`, { waitUntil: "networkidle" });
  await pause(1000);
  await page.getByRole("link", { name: /د\. طارق المنشاوي/ }).first().click();
  await page.waitForURL(/\/specialists\/[0-9a-f-]+/);
  await page.getByRole("link", { name: "كشف الحساب" }).click();
  await pause(1500);
  await page.screenshot({ path: resolve(shotsDir, "07-specialist-statement.png") });

  // 6. Finance (Today & Revenue)
  await page.goto(`${baseUrl}/finance?tab=today`, { waitUntil: "networkidle" });
  await pause(1400);
  await page.screenshot({ path: resolve(shotsDir, "08-finance-today.png") });
  await page.goto(`${baseUrl}/finance?tab=revenue`, { waitUntil: "networkidle" });
  await pause(1600);
  await page.screenshot({ path: resolve(shotsDir, "09-finance-revenue.png") });

  const videoPath = await page.video()?.path();
  await context.close();
  await browser.close();

  if (videoPath) {
    const finalPath = resolve(outDir, "bousla-demo-walkthrough.webm");
    renameSync(videoPath, finalPath);
    console.log(`[demo:record] Saved video: ${finalPath}`);
  }
  console.log(`[demo:record] Saved 1920x1080 screenshots: ${shotsDir}`);
} finally {
  server.kill("SIGKILL");
}
