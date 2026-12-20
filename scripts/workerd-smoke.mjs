// Workerd smoke test: `opennextjs-cloudflare preview` must serve the login
// page, accept a real staff sign-in, and render a protected page; sign-up
// must stay rejected. Usage: node scripts/workerd-smoke.mjs [baseUrl]
// Reads dev staff credentials from .env.local. Prints statuses only.
import { readFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const baseURL = process.argv[2] ?? "http://localhost:8787";

function readEnv(file) {
  const env = {};
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([^#=]+)=(.*)$/);
    if (m) env[m[1].trim()] = m[2].trim().replace(/^"|"$/g, "");
  }
  return env;
}

const env = readEnv(".env.local");
const email = env.STAFF_EMAIL;
const password = env.STAFF_PASSWORD;
if (!email || !password) throw new Error("STAFF_EMAIL/STAFF_PASSWORD missing in .env.local");

const failures = [];
function check(name, ok, detail) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name} ${detail}`);
  if (!ok) failures.push(name);
}

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ baseURL });
  const loginRes = await page.goto("/login", { waitUntil: "networkidle" });
  check("workerd-login-page", loginRes?.status() === 200, `status=${loginRes?.status()}`);

  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: "دخول" }).click();
  await page.waitForURL("**/", { timeout: 20000 });
  const shellVisible = await page.getByLabel("القائمة الرئيسية").first().isVisible().catch(() => false);
  check("workerd-login-success", shellVisible, `url=${page.url()}`);

  await page.goto("/clients");
  const clientsVisible = await page.getByRole("heading", { name: "العملاء" }).isVisible().catch(() => false);
  check("workerd-protected-page", clientsVisible, `url=${page.url()}`);

  const signup = await page.request.post("/api/auth/sign-up/email", {
    data: { name: "Probe", email: `probe-${Date.now()}@example.com`, password: "Password123!long" },
  });
  const body = await signup.json().catch(() => ({}));
  check(
    "workerd-signup-rejected",
    signup.status() === 400 && JSON.stringify(body).includes("EMAIL_PASSWORD_SIGN_UP_DISABLED"),
    `status=${signup.status()}`,
  );
} catch (error) {
  check("workerd-smoke-exception", false, String(error?.message ?? error).slice(0, 200));
} finally {
  await browser.close();
}

console.log(failures.length ? `SMOKE FAIL [${failures.join(",")}]` : "SMOKE PASS");
process.exit(failures.length ? 1 : 0);
