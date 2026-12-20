import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Page } from "@playwright/test";

import { AUTH_FILE } from "../global-setup";

export { AUTH_FILE };

export function readTestStaff(): { email: string; password: string } {
  if (process.env.STAFF_EMAIL && process.env.STAFF_PASSWORD) {
    return { email: process.env.STAFF_EMAIL, password: process.env.STAFF_PASSWORD };
  }
  const content = readFileSync(resolve(process.cwd(), ".env.test.local"), "utf8");
  const env: Record<string, string> = {};
  for (const line of content.split(/\r?\n/)) {
    const match = line.match(/^([^#=\s]+)=(.*)$/);
    if (match) env[match[1]] = match[2].trim().replace(/^"|"$/g, "");
  }
  return { email: env.STAFF_EMAIL ?? "", password: env.STAFF_PASSWORD ?? "" };
}

export async function loginWithTestStaff(page: Page): Promise<void> {
  const staff = readTestStaff();
  await page.goto("/login");
  await page.locator("#email").fill(staff.email);
  await page.locator("#password").fill(staff.password);
  await page.getByRole("button", { name: "دخول" }).click();
  await page.waitForURL("**/");
}

export async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    return doc.scrollWidth - doc.clientWidth;
  });
  if (overflow > 1) {
    throw new Error(`horizontal overflow: ${overflow}px at ${page.viewportSize()?.width}px width`);
  }
}
