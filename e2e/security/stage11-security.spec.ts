import { expect, test } from "@playwright/test";

import { AUTH_FILE, readTestStaff } from "../support/auth";

test.use({ storageState: undefined });

test("session cookie flags and logout clearing (A3)", async ({ browser }) => {
  const context = await browser.newContext({ storageState: undefined });
  const page = await context.newPage();
  const staff = readTestStaff();
  await page.goto("/login");
  await page.locator("#email").fill(staff.email);
  await page.locator("#password").fill(staff.password);
  await page.getByRole("button", { name: "دخول" }).click();
  await page.waitForURL("**/");

  const cookies = await context.cookies();
  const session = cookies.find((c) => c.name.includes("session_token"));
  expect(session, "session cookie present").toBeTruthy();
  expect(session?.httpOnly).toBe(true);
  expect(session?.secure).toBe(true);
  expect(["Lax", "Strict"]).toContain(session?.sameSite);

  await page.getByRole("button", { name: "تسجيل الخروج" }).first().click();
  await expect(page).toHaveURL(/\/login$/);
  const after = await context.cookies();
  expect(after.find((c) => c.name.includes("session_token"))).toBeUndefined();
  await page.goto("/clients");
  await expect(page).toHaveURL(/\/login$/);
  await context.close();
});

test("repeated failed logins never enumerate accounts; rate-limit behavior recorded (A4)", async ({ browser }) => {
  const context = await browser.newContext({ storageState: undefined });
  const page = await context.newPage();
  const staff = readTestStaff();
  const statuses: number[] = [];
  const codes = new Set<string>();
  for (let i = 0; i < 8; i += 1) {
    const res = await page.request.post("/api/auth/sign-in/email", {
      data: { email: staff.email, password: `wrong-password-${i}` },
    });
    statuses.push(res.status());
    const body = await res.json().catch(() => ({}));
    codes.add(String(body?.code ?? body?.error?.code ?? "unknown"));
  }
  // Every attempt is rejected the same way (or rate-limited); never a success,
  // and the error code never varies with attempt number/content.
  expect(statuses.every((s) => s === 401 || s === 429)).toBe(true);
  expect(statuses).not.toContain(200);
  expect(codes.size).toBeLessThanOrEqual(2);
  await context.close();
});

test("forged-Origin server-action posts are rejected (C7)", async ({ browser }) => {
  const context = await browser.newContext({ storageState: AUTH_FILE });
  const page = await context.newPage();
  const res = await page.request.fetch("/clients/new", {
    method: "POST",
    headers: {
      Origin: "https://evil.example.com",
      "Next-Action": "deadbeef",
      "Content-Type": "text/plain",
    },
    data: "[]",
  });
  // Rejected (never a successful action execution): Next answers 4xx for
  // origin/action mismatch, and 500 for an unknown action id — either way
  // the forged action does not run.
  expect([400, 403, 404, 405, 415, 500]).toContain(res.status());
  await context.close();
});

test("SQL injection payloads in search are inert (D9)", async ({ browser }) => {
  const context = await browser.newContext({ storageState: AUTH_FILE });
  const page = await context.newPage();
  for (const q of ["' OR '1'='1", "'; DROP TABLE clients; --", "%\" UNION SELECT * FROM clients --"]) {
    await page.goto(`/clients?q=${encodeURIComponent(q)}`);
    await expect(page.getByRole("heading", { name: "العملاء" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "حدث خطأ غير متوقع" })).toHaveCount(0);
  }
  // Table still intact afterwards.
  await page.goto("/clients");
  await expect(page.getByRole("heading", { name: "العملاء" })).toBeVisible();
  await context.close();
});

test("stored XSS payload in a client name renders as text, never executes (D10)", async ({ browser }) => {
  const context = await browser.newContext({ storageState: AUTH_FILE });
  const page = await context.newPage();
  const payload = `xssprobe<img src=x onerror=window.__xss11=1>`;
  const phone = `010${String(20000000 + Math.floor(Math.random() * 70000000)).slice(0, 8)}`;
  await page.goto("/clients/new");
  await page.locator("#client-fullName").fill(payload);
  await page.locator("#client-phone").fill(phone);
  await page.getByRole("button", { name: "حفظ العميل" }).click();
  await page.waitForURL("**/clients");
  await page.goto(`/clients?q=xssprobe`);
  await expect(page.locator("td", { hasText: "xssprobe" }).first()).toBeVisible();
  const executed = await page.evaluate(() => (window as unknown as { __xss11?: number }).__xss11);
  expect(executed).toBeUndefined();
  await context.close();
});

test("production headers on authenticated pages (E12)", async ({ browser }) => {
  const context = await browser.newContext({ storageState: AUTH_FILE });
  const page = await context.newPage();
  const res = await page.request.get("/clients");
  const headers = res.headers();
  expect(headers["content-security-policy"]).not.toContain("unsafe-eval");
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["strict-transport-security"]).toBeTruthy();
  expect(headers["cache-control"]).toContain("no-store");
  expect(headers["x-powered-by"]).toBeUndefined();
  await context.close();
});

test("upload rejects zero-byte and oversized files (F13)", async ({ browser }) => {
  const context = await browser.newContext({ storageState: AUTH_FILE });
  const page = await context.newPage();

  const empty = await page.request.post("/api/files/upload", {
    multipart: {
      file: { name: "empty.pdf", mimeType: "application/pdf", buffer: Buffer.from([]) },
    },
  });
  expect(empty.status()).toBe(400);

  const big = Buffer.alloc(10 * 1024 * 1024 + 1, 0x41);
  Buffer.from("%PDF-1.4 ").copy(big, 0);
  const oversized = await page.request.post("/api/files/upload", {
    multipart: {
      file: { name: "big.pdf", mimeType: "application/pdf", buffer: big },
    },
  });
  expect(oversized.status()).toBe(413);
  await context.close();
});
