import { mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium, type FullConfig } from "@playwright/test";

const AUTH_FILE = resolve(process.cwd(), "e2e/.auth/user.json");

function readStaff(): { email: string; password: string } {
  const fromProcess = {
    email: process.env.STAFF_EMAIL,
    password: process.env.STAFF_PASSWORD,
  };
  if (fromProcess.email && fromProcess.password) return fromProcess as { email: string; password: string };
  const content = readFileSync(resolve(process.cwd(), ".env.test.local"), "utf8");
  const env: Record<string, string> = {};
  for (const line of content.split(/\r?\n/)) {
    const match = line.match(/^([^#=\s]+)=(.*)$/);
    if (match) env[match[1]] = match[2].trim().replace(/^"|"$/g, "");
  }
  if (!env.STAFF_EMAIL || !env.STAFF_PASSWORD) {
    throw new Error("STAFF_EMAIL/STAFF_PASSWORD not found for Playwright login.");
  }
  return { email: env.STAFF_EMAIL, password: env.STAFF_PASSWORD };
}

/** Log in once through the real UI and persist storageState for all specs. */
export default async function globalSetup(config: FullConfig) {
  const baseURL = config.projects[0]?.use?.baseURL ?? "http://localhost:3100";
  const staff = readStaff();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ baseURL });
    await page.goto("/login");
    await page.locator("#email").fill(staff.email);
    await page.locator("#password").fill(staff.password);
    await page.getByRole("button", { name: "دخول" }).click();
    await page.waitForURL("**/");
    await page.waitForSelector("nav[aria-label='القائمة الرئيسية']");
    mkdirSync(resolve(process.cwd(), "e2e/.auth"), { recursive: true });
    await page.context().storageState({ path: AUTH_FILE });
  } finally {
    await browser.close();
  }
}

export { AUTH_FILE };
