import { execFileSync } from "node:child_process";
import { randomInt } from "node:crypto";
import { appendFileSync, chmodSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const LOWER = "abcdefghjkmnpqrstuvwxyz";
const DIGITS = "23456789";
const SYMBOLS = "!@#$%^&*-_";
const ALL = UPPER + LOWER + DIGITS + SYMBOLS;

export function generateStrongPassword(length = 24): string {
  const len = Math.max(20, length);
  const chars = [
    UPPER[randomInt(UPPER.length)]!,
    LOWER[randomInt(LOWER.length)]!,
    DIGITS[randomInt(DIGITS.length)]!,
    SYMBOLS[randomInt(SYMBOLS.length)]!,
  ];
  while (chars.length < len) {
    chars.push(ALL[randomInt(ALL.length)]!);
  }
  // Fisher-Yates shuffle with CSPRNG
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    const tmp = chars[i]!;
    chars[i] = chars[j]!;
    chars[j] = tmp;
  }
  return chars.join("");
}

function parseArgs(argv: string[]) {
  const args: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i]!;
    if (!token.startsWith("--")) continue;
    const key = token.slice(2);
    const next = argv[i + 1];
    if (!next || next.startsWith("--")) {
      args[key] = true;
    } else {
      args[key] = next;
      i += 1;
    }
  }
  return args;
}

function runNeon(args: string[]): string {
  const cmd = process.platform === "win32" ? "neon.cmd" : "neon";
  return execFileSync(cmd, args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    shell: process.platform === "win32",
  });
}

function resolveAuthBaseUrl(branch: string): string {
  const envFile =
    branch === "test"
      ? ".env.test.local"
      : branch === "dev"
        ? ".env.local"
        : branch === "production"
          ? ".env.prod.local"
          : `.env.${branch}.local`;

  try {
    const content = readFileSync(resolve(process.cwd(), envFile), "utf8");
    for (const line of content.split(/\r?\n/)) {
      const m = line.match(/^NEON_AUTH_BASE_URL=(.*)$/);
      if (m) return m[1].trim().replace(/^"|"$/g, "").replace(/\/$/, "");
    }
  } catch {
    // Fall through to neon CLI status lookup.
  }

  if (process.env.NEON_AUTH_BASE_URL) {
    return process.env.NEON_AUTH_BASE_URL.replace(/\/$/, "");
  }

  const statusOut = runNeon(["neon-auth", "status", "--branch", branch]);
  const urlMatch = statusOut.match(/https:\/\/[^\s]+/);
  if (!urlMatch) {
    throw new Error(`Could not determine NEON_AUTH_BASE_URL for branch "${branch}".`);
  }
  return urlMatch[0].replace(/\/$/, "");
}

export async function createStaffOnBranch(opts: {
  name: string;
  email: string;
  branch: string;
  allowProduction: boolean;
  saveTo?: string;
}): Promise<{ email: string; password: string; name: string; branch: string }> {
  const { name, email, branch, allowProduction, saveTo } = opts;

  if (!name.trim() || !email.trim() || !email.includes("@")) {
    throw new Error("Both --name and a valid --email are required.");
  }

  if ((branch === "production" || branch === "main") && !allowProduction) {
    throw new Error(
      `Refusing to touch branch "${branch}" without --i-know-this-is-production.`,
    );
  }

  const baseUrl = resolveAuthBaseUrl(branch);
  const password = generateStrongPassword(24);
  const origin = new URL(baseUrl).origin;

  // Temporarily allow sign-up on target branch, create user, ALWAYS re-disable in finally.
  runNeon(["neon-auth", "config", "email-password", "update", "--branch", branch, "--disable-sign-up", "false"]);
  try {
    const signUpRes = await fetch(`${baseUrl}/sign-up/email`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: origin },
      body: JSON.stringify({ name: name.trim(), email: email.trim().toLowerCase(), password }),
    });
    if (!signUpRes.ok) {
      const body = await signUpRes.text().catch(() => "");
      throw new Error(`Sign-up failed (HTTP ${signUpRes.status}): ${body.slice(0, 200)}`);
    }
  } finally {
    runNeon(["neon-auth", "config", "email-password", "update", "--branch", branch, "--disable-sign-up", "true"]);
  }

  // Verify public sign-up is disabled again.
  const cfgRaw = runNeon([
    "neon-auth",
    "config",
    "email-password",
    "get",
    "--branch",
    branch,
    "--output",
    "json",
  ]);
  const cfg = JSON.parse(cfgRaw) as { disable_sign_up?: boolean };
  if (cfg.disable_sign_up !== true) {
    throw new Error(`WARNING: public sign-up on branch "${branch}" did not report disabled!`);
  }

  // Verify the newly created account can actually sign in.
  const signInRes = await fetch(`${baseUrl}/sign-in/email`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin },
    body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
  });
  if (!signInRes.ok) {
    throw new Error(`Verification sign-in failed (HTTP ${signInRes.status}).`);
  }

  if (saveTo) {
    const fullPath = resolve(process.cwd(), saveTo);
    mkdirSync(dirname(fullPath), { recursive: true });
    const entry = `[${branch}] ${name.trim()} | ${email.trim().toLowerCase()} | ${password}\n`;
    appendFileSync(fullPath, entry, { encoding: "utf8", mode: 0o600 });
    try {
      chmodSync(fullPath, 0o600);
    } catch {
      // chmod may be a no-op on Windows NTFS.
    }
  }

  return { name: name.trim(), email: email.trim().toLowerCase(), password, branch };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const name = String(args.name ?? process.env.STAFF_NAME ?? "");
  const email = String(args.email ?? process.env.STAFF_EMAIL ?? "");
  const branch = String(args.branch ?? "dev");
  const allowProduction = Boolean(args["i-know-this-is-production"]);
  const saveTo = typeof args["save-to"] === "string" ? args["save-to"] : undefined;

  const created = await createStaffOnBranch({ name, email, branch, allowProduction, saveTo });
  console.log("Staff account created and verified via sign-in (printed ONCE):");
  console.log(`  Branch:   ${created.branch}`);
  console.log(`  Name:     ${created.name}`);
  console.log(`  Email:    ${created.email}`);
  console.log(`  Password: ${created.password}`);
}

const isMain = process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/create-staff.ts");
if (isMain) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
