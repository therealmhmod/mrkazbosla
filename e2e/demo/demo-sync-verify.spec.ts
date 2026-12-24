import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "@playwright/test";

import { stableDemoUuid } from "../../src/demo/loader";

const QA_DIR = resolve(process.cwd(), "demo-output/qa");
mkdirSync(QA_DIR, { recursive: true });

test.describe("Demo Sync Verification (Items A, B, F, H)", () => {
  test("heavy 1000+ timeline client, empty client, invalid date range, Arabic-normalized search, no HSTS in demo", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "error") consoleErrors.push(m.text());
    });
    page.on("pageerror", (e) => pageErrors.push(e.message));

    // H: Demo localhost must NOT send HSTS header
    const loginRes = await page.goto("/login");
    expect(loginRes?.status()).toBe(200);
    expect(loginRes?.headers()["strict-transport-security"]).toBeUndefined();

    // B: html[data-demo-mode="1"] suppresses Neon cold-start notice in demo
    const demoAttr = await page.evaluate(() => document.documentElement.dataset.demoMode);
    expect(demoAttr).toBe("1");

    await page.getByRole("button", { name: "تعبئة البيانات تلقائيًا" }).click();
    await page.getByRole("button", { name: "دخول" }).click();
    await page.waitForURL("**/");

    // F: Arabic-normalized search (أ/ا, ى/ي, ة/ه)
    await page.goto("/clients?q=%D8%A7%D8%AD%D9%85%D8%AF"); // "احمد" without hamza
    await expect(page.getByText("أحمد فتحي النجار")).toBeVisible();

    await page.goto("/clients?q=%D8%B3%D9%84%D9%85%D9%8A"); // "سلمي" with ي instead of ى
    await expect(page.getByText("سلمى وائل الشبراوي")).toBeVisible();

    // A: Heavy 1,000+ timeline event client across 24 months (Swimlanes, Mind Map, List, range, invalid range)
    const heavyId = stableDemoUuid("client", "cl-star-heavy");
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto(`/clients/${heavyId}?tab=timeline`);
    await expect(page.getByRole("heading", { name: "وليد محمود الشاذلي" })).toBeVisible();
    await expect(page.getByText(/520/)).toBeVisible();
    await page.screenshot({ path: resolve(QA_DIR, "23-star-heavy-timeline-1920.png") });

    // Switch to Mind Map & List
    await page.getByRole("link", { name: "الخريطة" }).click();
    await page.waitForTimeout(500);
    await page.getByRole("link", { name: "القائمة" }).click();
    await page.waitForTimeout(400);

    // Invalid date range shows Arabic error instead of crashing
    await page.goto(`/clients/${heavyId}?tab=timeline&from=2026-12-01&to=2026-01-01`);
    await expect(page.getByText("تاريخ البداية يجب أن يكون قبل أو مساويًا لتاريخ النهاية")).toBeVisible();

    // A: Empty/minimal client (0 sessions, 0 appointments, 0 payments)
    const emptyId = stableDemoUuid("client", "cl-star-empty");
    await page.goto(`/clients/${emptyId}?tab=timeline`);
    await expect(page.getByRole("heading", { name: "يارا سامي عبد الله" })).toBeVisible();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
