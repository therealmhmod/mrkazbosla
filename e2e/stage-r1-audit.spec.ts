import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { AUTH_FILE } from "./support/auth";

test.use({ storageState: undefined });

const MAIN_ROUTES = [
  "/",
  "/clients",
  "/clients/new",
  "/calendar",
  "/followups",
  "/specialists",
  "/services",
  "/finance",
  "/finance?tab=revenue",
  "/finance?tab=debts",
  "/finance?tab=credits",
  "/audit",
  "/settings",
];

test("accessibility (axe) and console/pageerror audit across all main routes", async ({ browser }) => {
  test.setTimeout(180_000);
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const axeFindings: Array<{ route: string; id: string; impact: string | null | undefined; count: number }> = [];

  // 1. Login page (unauthenticated)
  const anon = await browser.newContext({ storageState: undefined });
  const anonPage = await anon.newPage();
  anonPage.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(`/login: ${msg.text()}`);
  });
  anonPage.on("pageerror", (err) => pageErrors.push(`/login: ${err.message}`));
  await anonPage.goto("/login", { waitUntil: "networkidle" });
  const loginAxe = await new AxeBuilder({ page: anonPage }).analyze();
  for (const v of loginAxe.violations) {
    axeFindings.push({ route: "/login", id: v.id, impact: v.impact, count: v.nodes.length });
  }
  await anon.close();

  // 2. Authenticated main routes + first client/specialist detail pages
  const authed = await browser.newContext({ storageState: AUTH_FILE });
  const page = await authed.newPage();
  let currentRoute = "";
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(`${currentRoute}: ${msg.text()}`);
  });
  page.on("pageerror", (err) => pageErrors.push(`${currentRoute}: ${err.message}`));

  for (const route of MAIN_ROUTES) {
    currentRoute = route;
    const res = await page.goto(route, { waitUntil: "networkidle" });
    expect(res?.status(), route).toBe(200);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    const results = await new AxeBuilder({ page }).analyze();
    for (const v of results.violations) {
      axeFindings.push({ route, id: v.id, impact: v.impact, count: v.nodes.length });
    }
  }

  // Also check a client profile (overview + timeline) and specialist profile
  await page.goto("/clients", { waitUntil: "networkidle" });
  const clientHref = await page.locator("a[href^='/clients/']").first().getAttribute("href");
  if (clientHref && !clientHref.endsWith("/new")) {
    for (const sub of [clientHref, `${clientHref}?tab=timeline`, `${clientHref}?tab=payments`]) {
      currentRoute = sub;
      const res = await page.goto(sub, { waitUntil: "networkidle" });
      expect(res?.status(), sub).toBe(200);
      const results = await new AxeBuilder({ page }).analyze();
      for (const v of results.violations) {
        axeFindings.push({ route: sub, id: v.id, impact: v.impact, count: v.nodes.length });
      }
    }
  }

  await page.goto("/specialists", { waitUntil: "networkidle" });
  const specHref = await page.locator("a[href^='/specialists/']").first().getAttribute("href");
  if (specHref) {
    for (const sub of [specHref, `${specHref}?tab=statement`]) {
      currentRoute = sub;
      const res = await page.goto(sub, { waitUntil: "networkidle" });
      expect(res?.status(), sub).toBe(200);
      const results = await new AxeBuilder({ page }).analyze();
      for (const v of results.violations) {
        axeFindings.push({ route: sub, id: v.id, impact: v.impact, count: v.nodes.length });
      }
    }
  }

  await authed.close();

  console.log("AUDIT_CONSOLE_ERRORS:", JSON.stringify(consoleErrors));
  console.log("AUDIT_PAGE_ERRORS:", JSON.stringify(pageErrors));
  console.log("AUDIT_AXE_VIOLATIONS:", JSON.stringify(axeFindings));

  expect(pageErrors, "uncaught page errors").toEqual([]);
  expect(consoleErrors, "console errors").toEqual([]);
  const criticalOrSerious = axeFindings.filter((f) => f.impact === "critical" || f.impact === "serious");
  expect(criticalOrSerious, `critical/serious axe violations: ${JSON.stringify(criticalOrSerious)}`).toEqual([]);
});
