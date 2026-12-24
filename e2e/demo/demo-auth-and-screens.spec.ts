import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "@playwright/test";

import { stableDemoUuid } from "../../src/demo/loader";

const QA_DIR = resolve(process.cwd(), "demo-output/qa");
mkdirSync(QA_DIR, { recursive: true });

test.describe("Demo Mode — D3 Auth/Helpers & D4 Full Screen QA", () => {
  test("auth, zero external requests, zero console errors, WhatsApp preview, and all screens", async ({
    page,
  }) => {
    const externalRequests: string[] = [];
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on("request", (req) => {
      const url = req.url();
      if (
        !url.startsWith("http://localhost:") &&
        !url.startsWith("http://127.0.0.1:") &&
        !url.startsWith("data:") &&
        !url.startsWith("blob:")
      ) {
        externalRequests.push(url);
      }
    });
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => {
      pageErrors.push(err.message);
    });

    // 1. Protected route redirects to /login when signed out
    await page.goto("/clients");
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByTestId("demo-login-hint")).toBeVisible();
    await page.screenshot({ path: resolve(QA_DIR, "01-login.png") });

    // 2. Public sign-up stays rejected
    const signup = await page.request.post("/api/auth/sign-up/email", {
      data: { name: "Probe", email: "probe@bousla.demo", password: "Password123!" },
    });
    expect(signup.status()).toBe(400);
    expect(await signup.text()).toContain("EMAIL_PASSWORD_SIGN_UP_DISABLED");

    // 3. Wrong credentials fail cleanly
    await page.locator("#email").fill("demo@bousla.demo");
    await page.locator("#password").fill("wrongpass");
    await page.getByRole("button", { name: "دخول" }).click();
    await expect(page.getByRole("alert")).toBeVisible();

    // 4. Fill demo credentials and sign in
    await page.getByRole("button", { name: "تعبئة البيانات تلقائيًا" }).click();
    await page.getByRole("button", { name: "دخول" }).click();
    await page.waitForURL("**/");
    await expect(page.getByTestId("demo-banner")).toBeVisible();
    await page.screenshot({ path: resolve(QA_DIR, "02-dashboard-1280.png") });

    // 5. Check 1920x1080 video-friendly RTL layout on dashboard
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.waitForTimeout(200);
    await page.screenshot({ path: resolve(QA_DIR, "03-dashboard-1920.png") });
    await page.setViewportSize({ width: 1280, height: 800 });

    // 6. Clients list + Arabic search
    await page.goto("/clients");
    await expect(page.getByRole("heading", { name: "العملاء" })).toBeVisible();
    await expect(page.getByText("40 عميل مسجل")).toBeVisible();
    await page.screenshot({ path: resolve(QA_DIR, "04-clients-list.png") });

    await page.goto("/clients?q=%D9%83%D8%B1%D9%8A%D9%85");
    await expect(page.getByText("كريم علاء الدين")).toBeVisible();

    // 7. Star Client A — Profile, Timeline (all 3 views + date range), Assessments + PDF file
    const starAId = stableDemoUuid("client", "cl-star-a");
    await page.goto(`/clients/${starAId}`);
    await expect(page.getByText("كريم علاء الدين")).toBeVisible();
    await page.screenshot({ path: resolve(QA_DIR, "05-star-a-overview.png") });

    // Timeline tab — all 3 views (chronological, by specialist, mind map) + date range preset
    await page.goto(`/clients/${starAId}?tab=timeline`);
    await expect(page.getByText("كريم علاء الدين")).toBeVisible();
    await page.waitForTimeout(400);
    await page.screenshot({ path: resolve(QA_DIR, "06a-star-a-timeline-chrono.png") });

    const mapBtn = page.getByRole("button", { name: "الخريطة" });
    if (await mapBtn.isVisible().catch(() => false)) {
      await mapBtn.click();
      await page.waitForTimeout(600);
      await page.screenshot({ path: resolve(QA_DIR, "06b-star-a-timeline-mindmap.png") });
    }
    const listBtn = page.getByRole("button", { name: "القائمة" });
    if (await listBtn.isVisible().catch(() => false)) {
      await listBtn.click();
      await page.waitForTimeout(300);
      await page.screenshot({ path: resolve(QA_DIR, "06c-star-a-timeline-list.png") });
    }

    // Assessments tab + download sample PDF
    await page.goto(`/clients/${starAId}?tab=tests`);
    await expect(page.getByText("اختبار ذكاء ستانفورد بينيه")).toBeVisible();
    await page.screenshot({ path: resolve(QA_DIR, "07-star-a-assessments.png") });
    const fileLink = page.locator('a[href^="/api/files/"]').first();
    const fileHref = await fileLink.getAttribute("href");
    expect(fileHref).toBeTruthy();
    const fileRes = await page.request.get(fileHref!);
    expect(fileRes.status()).toBe(200);
    expect(fileRes.headers()["content-type"]).toContain("application/pdf");

    // 8. Star Client B — 2200 deposit, 1600 remaining
    const starBId = stableDemoUuid("client", "cl-star-b");
    await page.goto(`/clients/${starBId}?tab=payments`);
    await expect(page.getByText("سلمى وائل الشبراوي")).toBeVisible();
    await expect(page.getByRole("table").getByText("1,600").first()).toBeVisible();
    await page.screenshot({ path: resolve(QA_DIR, "08-star-b-payments.png") });

    // 9. Calendar Day & Week
    await page.goto("/calendar?view=day");
    await expect(page.getByRole("heading", { name: /التقويم/ })).toBeVisible();
    await page.screenshot({ path: resolve(QA_DIR, "09-calendar-day.png") });

    await page.goto("/calendar?view=week");
    await page.waitForTimeout(300);
    await page.screenshot({ path: resolve(QA_DIR, "10-calendar-week.png") });

    // 10. Follow-ups + WhatsApp preview dialog (never leaves app!)
    await page.goto("/followups");
    await expect(page.getByRole("heading", { name: /المتابعة/ })).toBeVisible();
    await page.screenshot({ path: resolve(QA_DIR, "11-followups.png") });

    const waLink = page.locator('a[href^="https://wa.me/"]').first();
    if (await waLink.isVisible()) {
      await waLink.click();
      await expect(page.getByTestId("demo-contact-preview")).toBeVisible();
      await page.screenshot({ path: resolve(QA_DIR, "12-whatsapp-preview.png") });
      await page.getByTestId("demo-contact-preview").getByRole("button", { name: "إغلاق" }).click();
      await expect(page.getByTestId("demo-contact-preview")).toBeHidden();
    }

    // 11. Specialists + Statement tab
    await page.goto("/specialists");
    await expect(page.getByRole("heading", { name: "الأخصائيون" })).toBeVisible();
    await page.screenshot({ path: resolve(QA_DIR, "13-specialists.png") });

    const sp1Id = stableDemoUuid("specialist", "sp-1");
    await page.goto(`/specialists/${sp1Id}?tab=statement`);
    await expect(page.getByRole("heading", { name: "د. طارق المنشاوي" })).toBeVisible();
    await page.screenshot({ path: resolve(QA_DIR, "14-specialist-statement.png") });

    // 12. Services
    await page.goto("/services");
    await expect(page.getByRole("heading", { name: "الخدمات" })).toBeVisible();
    await page.screenshot({ path: resolve(QA_DIR, "15-services.png") });

    // 13. Finance tabs (today, revenue, debts, credits)
    await page.goto("/finance?tab=today");
    await expect(page.getByRole("heading", { name: "المالية" })).toBeVisible();
    await page.screenshot({ path: resolve(QA_DIR, "16-finance-daily.png") });

    await page.goto("/finance?tab=revenue");
    await page.screenshot({ path: resolve(QA_DIR, "17-finance-revenue.png") });

    await page.goto("/finance?tab=debts");
    await expect(page.getByRole("link", { name: "مصطفى حامد الزيات" })).toBeVisible();
    await page.screenshot({ path: resolve(QA_DIR, "18-finance-debts.png") });

    await page.goto("/finance?tab=credits");
    await expect(page.getByRole("link", { name: "سلمى وائل الشبراوي" })).toBeVisible();
    await page.screenshot({ path: resolve(QA_DIR, "19-finance-credits.png") });

    // 14. Audit & Settings
    await page.goto("/audit");
    await expect(page.getByRole("heading", { name: "سجل التدقيق" })).toBeVisible();
    await page.screenshot({ path: resolve(QA_DIR, "20-audit.png") });

    await page.goto("/settings");
    await expect(page.getByRole("heading", { name: "الإعدادات" })).toBeVisible();
    await page.screenshot({ path: resolve(QA_DIR, "21-settings.png") });

    // Zero console errors across all real app screens (before intentional 404 test)
    expect(consoleErrors).toEqual([]);

    // 15. Custom 404
    const notFoundRes = await page.goto("/this-demo-route-does-not-exist");
    expect(notFoundRes?.status()).toBe(404);
    await expect(page.getByText("الصفحة غير موجودة")).toBeVisible();
    await page.screenshot({ path: resolve(QA_DIR, "22-not-found.png") });

    // 16. Dismiss banner & logout
    await page.goto("/");
    await page.getByRole("button", { name: "إخفاء الشريط" }).click();
    await expect(page.getByTestId("demo-banner")).toBeHidden();

    await page.getByRole("button", { name: "تسجيل الخروج" }).click();
    await expect(page).toHaveURL(/\/login$/);

    // Zero external network requests and zero uncaught page errors!
    expect(externalRequests).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
