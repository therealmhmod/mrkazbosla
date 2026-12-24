/**
 * CI / lint guard: fail if any file in `src/` uses physical Tailwind
 * directional classes instead of logical RTL-safe classes.
 *
 * Intentional physical exceptions must carry `rtl-allow-physical` on the same line.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const SRC_DIR = join(process.cwd(), "src");
const PHYSICAL_CLASS_RE =
  /(?:^|[\s"'`:])(-?(?:ml|mr|pl|pr|left|right|rounded-l|rounded-r|border-l|border-r|space-x)-[\w./[\]-]+|text-left|text-right)(?=$|[\s"'`])/g;

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else if (/\.(ts|tsx)$/.test(entry)) out.push(full);
  }
  return out;
}

const violations = [];
for (const file of walk(SRC_DIR)) {
  const lines = readFileSync(file, "utf8").split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.includes("rtl-allow-physical")) continue;
    // Skip pure comment lines
    if (/^\s*(\/\/|\*)/.test(line)) continue;
    const matches = [...line.matchAll(PHYSICAL_CLASS_RE)].map((m) => m[1]);
    if (matches.length > 0) {
      violations.push(`${relative(process.cwd(), file)}:${i + 1} [${matches.join(", ")}]`);
    }
  }
}

if (violations.length > 0) {
  console.error("RTL logical-property check FAILED — physical Tailwind classes found:");
  for (const v of violations) console.error(`  - ${v}`);
  process.exit(1);
}

console.log("lint:rtl PASS — 0 physical Tailwind classes in src/");
