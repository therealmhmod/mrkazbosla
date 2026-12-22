import { expect, test } from "@playwright/test";

import { AUTH_FILE } from "../support/auth";

test.use({ storageState: undefined });

const RANDOM_UUID = "00000000-0000-4000-8000-000000000099";

test("unknown route: custom Arabic 404 with real HTTP 404, signed in and out", async ({ browser }) => {
  const anon = await browser.newContext({ storageState: undefined });
  const anonPage = await anon.newPage();
  const anonRes = await anonPage.goto("/this-page-does-not-exist");
  expect(anonRes?.status()).toBe(404);
  await expect(anonPage.getByRole("heading", { name: "الصفحة غير موجودة" })).toBeVisible();
  await anon.close();

  const authed = await browser.newContext({ storageState: AUTH_FILE });
  const page = await authed.newPage();
  const res = await page.goto("/this-page-does-not-exist");
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "الصفحة غير موجودة" })).toBeVisible();
  await expect(page.getByRole("link", { name: "العودة للرئيسية" })).toBeVisible();
  await authed.close();
});

test("unknown and malformed entity ids show the custom 404 (never 500, never another record)", async ({ browser }) => {
  const context = await browser.newContext({ storageState: AUTH_FILE });
  const page = await context.newPage();
  for (const path of [
    `/clients/${RANDOM_UUID}`,
    "/clients/not-a-uuid",
    `/clients/${RANDOM_UUID}/edit`,
    `/specialists/${RANDOM_UUID}`,
    "/specialists/not-a-uuid",
  ]) {
    const res = await page.goto(path);
    expect(res?.status(), path).toBe(404);
    await expect(page.getByRole("heading", { name: "الصفحة غير موجودة" })).toBeVisible();
  }
  await context.close();
});

test("unknown API paths return JSON 404 (never HTML)", async ({ browser }) => {
  const context = await browser.newContext({ storageState: AUTH_FILE });
  const page = await context.newPage();
  for (const method of ["GET", "POST"] as const) {
    const res = await page.request.fetch("/api/does-not-exist", { method });
    expect(res.status()).toBe(404);
    expect(res.headers()["content-type"]).toContain("application/json");
    const body = await res.json();
    expect(body.error).toBe("NOT_FOUND");
  }
  // Unknown file key is also a JSON 404.
  const fileRes = await page.request.get(
    "/api/files/assessments/00000000-0000-4000-8000-000000000099.pdf",
  );
  expect(fileRes.status()).toBe(404);
  await context.close();
});

test("a failing server render shows the friendly Arabic error page (no stack/SQL)", async ({ browser }) => {
  const context = await browser.newContext({ storageState: AUTH_FILE });
  const page = await context.newPage();
  // 9999-99-99 passes the date-shape regex but is not a real date, so the
  // calendar render throws and the (app) error boundary replaces the page.
  await page.goto("/calendar?view=week&date=9999-99-99");
  await expect(page.getByRole("heading", { name: "حدث خطأ غير متوقع" })).toBeVisible();
  await expect(page.getByRole("button", { name: "حاول مرة أخرى" })).toBeVisible();
  const bodyText = await page.locator("body").innerText();
  expect(bodyText).not.toContain("RangeError");
  expect(bodyText).not.toMatch(/\bat\s+\w+.*\(/);
  expect(bodyText).not.toContain("SELECT");
  await context.close();
});

test("unauthenticated API and page access stays denied after all stages", async ({ browser }) => {
  const context = await browser.newContext({ storageState: undefined });
  const page = await context.newPage();
  for (const path of ["/followups", "/audit", "/finance", "/settings", `/clients/${RANDOM_UUID}`]) {
    const res = await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
    expect(res?.status()).not.toBe(500);
  }
  const api = await page.request.get("/api/files/assessments/x.pdf");
  expect(api.status()).toBe(401);
  await context.close();
});
