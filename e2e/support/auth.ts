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

/**
 * Page-level horizontal overflow: elements outside any scroll/clip container
 * must fit the viewport, and the body itself must not scroll sideways.
 * (Content inside an overflow-x-auto table wrapper scrolls internally by
 * design; Chrome still counts RTL overflow of such containers in
 * documentElement.scrollWidth, so that raw number is not page overflow.)
 */
export async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    let maxRight = 0;
    for (const el of document.querySelectorAll("*")) {
      let ancestor = el.parentElement;
      let insideScrollContainer = false;
      while (ancestor) {
        const ox = getComputedStyle(ancestor).overflowX;
        if (ox === "auto" || ox === "scroll" || ox === "hidden" || ox === "clip") {
          insideScrollContainer = true;
          break;
        }
        ancestor = ancestor.parentElement;
      }
      if (insideScrollContainer) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width > 0) maxRight = Math.max(maxRight, rect.right);
    }
    return Math.max(0, maxRight - vw, document.body.scrollWidth - vw);
  });
  if (overflow > 1) {
    throw new Error(`horizontal overflow: ${overflow}px at ${page.viewportSize()?.width}px width`);
  }
}
