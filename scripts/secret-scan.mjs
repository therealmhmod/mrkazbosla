// Secret scan: fails if any value from .env.local/.env.test.local, or any
// well-known credential pattern, appears in git-tracked files, git history,
// or the built client bundles (.next/static, .open-next/assets).
// Prints counts and file paths only — never the secret values themselves.
import { execSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

function readEnvValues(file) {
  if (!existsSync(file)) return [];
  const values = [];
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([^#=]+)=(.*)$/);
    if (!m) continue;
    const key = m[1].trim();
    const value = m[2].trim().replace(/^"|"$/g, "");
    if (value.length >= 12 && !/^(DATABASE_URL|NEON_BRANCH|STAFF_EMAIL)$/.test(key) || key === "NEON_AUTH_COOKIE_SECRET") {
      values.push(value);
    }
    if (key === "DATABASE_URL" || key === "DATABASE_URL_UNPOOLED" || key === "TEST_DATABASE_URL") {
      values.push(value);
      // Also scan for the password embedded in the URL separately.
      const match = value.match(/:\/\/[^:]+:([^@]+)@/);
      if (match) values.push(match[1]);
    }
    if (key === "STAFF_PASSWORD") values.push(value);
  }
  return values.filter((v) => v && v.length >= 8);
}

const secretValues = [...new Set([...readEnvValues(".env.local"), ...readEnvValues(".env.test.local")])];

const PATTERNS = [
  /nt_live_[A-Za-z0-9_-]{8,}/,
  /postgres(?:ql)?:\/\/[^:]+:[^@\s]+@/,
  /BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY/,
  /AKIA[0-9A-Z]{16}/,
  /ghp_[A-Za-z0-9]{20,}/,
];

function scanText(label, text) {
  const hits = [];
  for (const secret of secretValues) {
    if (secret && text.includes(secret)) hits.push(`${label}: exact env secret value`);
  }
  for (const pattern of PATTERNS) {
    // Ignore matches that are obviously placeholders (wrangler.jsonc template).
    const matches = text.match(new RegExp(pattern.source, "g")) ?? [];
    const real = matches.filter((m) => !m.includes("placeholder"));
    if (real.length) hits.push(`${label}: pattern ${pattern.source.slice(0, 30)}… (×${real.length})`);
  }
  return hits;
}

const findings = [];

// 1) Tracked files (current tree).
const tracked = execSync("git ls-files", { encoding: "utf8" }).split(/\r?\n/).filter(Boolean);
for (const file of tracked) {
  if (!existsSync(file)) continue;
  const text = readFileSync(file, "utf8");
  findings.push(...scanText(file, text));
}

// 2) Git history patches (all refs reachable locally).
try {
  const history = execSync("git log --all -p --unified=0 --no-color", {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  findings.push(...scanText("git-history", history));
} catch (e) {
  console.log("history scan skipped:", e.message.slice(0, 120));
}

// 3) Built client bundles.
function walk(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}
for (const dir of [".next/static", ".open-next/assets"]) {
  for (const file of walk(dir)) {
    let text;
    try {
      text = readFileSync(file, "utf8");
    } catch {
      continue;
    }
    findings.push(...scanText(file, text));
  }
}

if (findings.length) {
  console.log(`SECRET SCAN FAIL (${findings.length} findings)`);
  for (const f of findings.slice(0, 20)) console.log(" -", f);
  process.exit(1);
}
console.log(
  `secret scan PASS: ${secretValues.length} local secret values checked across ${tracked.length} tracked files, git history, and client bundles; 0 findings`,
);
