import { expect, test } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

import { AUTH_FILE, expectNoHorizontalOverflow, loginWithTestStaff } from "./support/auth";

test.use({ storageState: undefined });

test("signed-out visitor is redirected from protected pages to login", async ({ page }) => {
  await page.goto("/clients");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "تسجيل الدخول" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
});

test("wrong password shows a generic Arabic error (no account enumeration)", async ({ page }) => {
  await page.goto("/login");
  await page.locator("#email").fill("nobody@example.com");
  await page.locator("#password").fill("definitely-wrong-123");
  await page.getByRole("button", { name: "دخول" }).click();
  await expect(page.locator('p[role="alert"]')).toContainText("غير صحيحة");
});

test("test staff can log in through the UI and sees the app shell", async ({ page }) => {
  await loginWithTestStaff(page);
  await expect(page.getByLabel("القائمة الرئيسية").getByText("الرئيسية")).toBeVisible();
  await expect(page.getByPlaceholder("ابحث باسم العميل أو رقم الهاتف…")).toBeVisible();
  await expect(page.getByRole("button", { name: "جديد" })).toBeVisible();
});

test("authenticated shell has no horizontal overflow at 1280px and 390px", async ({ browser }) => {
  const context = await browser.newContext({ storageState: AUTH_FILE });
  const page = await context.newPage();
  await page.goto("/");
  await expectNoHorizontalOverflow(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/clients");
  await expect(page.getByRole("heading", { name: "العملاء" })).toBeVisible();
  await expectNoHorizontalOverflow(page);
  mkdirSync(resolve(process.cwd(), "e2e/screenshots"), { recursive: true });
  await page.screenshot({ path: resolve(process.cwd(), "e2e/screenshots/stage00-clients-390.png") });
  await context.close();
});

test("logout ends the session (protected pages redirect again)", async ({ browser }) => {
  // Sign in with a fresh session so logging out does not revoke the shared AUTH_FILE session.
  const context = await browser.newContext({ storageState: undefined });
  const page = await context.newPage();
  await loginWithTestStaff(page);
  await expect(page.getByLabel("القائمة الرئيسية")).toBeVisible();
  await page.getByRole("button", { name: "تسجيل الخروج" }).first().click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/clients");
  await expect(page).toHaveURL(/\/login$/);
  await context.close();
});
