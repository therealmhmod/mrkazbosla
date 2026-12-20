// Generates gitignored wrangler.local.jsonc for local workerd preview:
// same as wrangler.jsonc but Hyperdrive's localConnectionString points at
// the dev-branch pooled DATABASE_URL from .env.local (miniflare proxies it,
// since workerd itself cannot open raw TCP sockets to Neon).
import { readFileSync, writeFileSync } from "node:fs";

const env = {};
for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const m = line.match(/^([^#=]+)=(.*)$/);
  if (m) env[m[1].trim()] = m[2].trim().replace(/^"|"$/g, "");
}
const url = env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL missing in .env.local");

const base = readFileSync("wrangler.jsonc", "utf8");
const local = base.replace(
  /"localConnectionString"\s*:\s*"[^"]*"/,
  `"localConnectionString": ${JSON.stringify(url)}`,
);
if (local === base) throw new Error("placeholder localConnectionString not found in wrangler.jsonc");
writeFileSync("wrangler.local.jsonc", local);
console.log("wrangler.local.jsonc written (gitignored)");
