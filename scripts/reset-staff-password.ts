import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import postgres from "postgres";

import { createStaffOnBranch } from "./create-staff";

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
    input: "y\n",
    stdio: ["pipe", "pipe", "pipe"],
    timeout: 20_000,
    shell: process.platform === "win32",
  });
}

function resolveDbUrl(branch: string): string {
  const envFile =
    branch === "test"
      ? ".env.test.local"
      : branch === "dev"
        ? ".env.local"
        : branch === "production"
          ? ".env.prod.local"
          : `.env.${branch}.local`;
  const content = readFileSync(resolve(process.cwd(), envFile), "utf8");
  for (const line of content.split(/\r?\n/)) {
    const m = line.match(/^DATABASE_URL_UNPOOLED=(.*)$/) ?? line.match(/^DATABASE_URL=(.*)$/);
    if (m) return m[1].trim().replace(/^"|"$/g, "");
  }
  throw new Error(`DATABASE_URL not found in ${envFile}`);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const email = String(args.email ?? "").trim().toLowerCase();
  const branch = String(args.branch ?? "dev");
  const allowProduction = Boolean(args["i-know-this-is-production"]);
  const saveTo = typeof args["save-to"] === "string" ? args["save-to"] : undefined;

  if (!email || !email.includes("@")) {
    throw new Error("--email is required.");
  }
  if ((branch === "production" || branch === "main") && !allowProduction) {
    throw new Error(
      `Refusing to touch branch "${branch}" without --i-know-this-is-production.`,
    );
  }

  const sql = postgres(resolveDbUrl(branch), { max: 1, prepare: false });
  let userId = "";
  let existingName = "";
  try {
    const rows = await sql<{ id: string; name: string }[]>`
      SELECT id, name FROM neon_auth."user" WHERE lower(email) = ${email} LIMIT 1
    `;
    if (!rows.length) {
      throw new Error(`No Neon Auth user found with email ${email} on branch "${branch}".`);
    }
    userId = rows[0]!.id;
    existingName = rows[0]!.name || email;
  } finally {
    await sql.end({ timeout: 5 });
  }

  runNeon(["neon-auth", "user", "delete", userId, "--branch", branch]);
  const created = await createStaffOnBranch({
    name: String(args.name ?? existingName),
    email,
    branch,
    allowProduction,
    saveTo,
  });

  console.log("Staff password reset and verified via sign-in (printed ONCE):");
  console.log(`  Branch:   ${created.branch}`);
  console.log(`  Name:     ${created.name}`);
  console.log(`  Email:    ${created.email}`);
  console.log(`  Password: ${created.password}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
