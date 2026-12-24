import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const OPEN_NEXT_DIR = resolve(process.cwd(), ".open-next");
const FORBIDDEN_PATTERNS = [
  "@electric-sql/pglite",
  "pglite.wasm",
  "pglite.data",
  "createPgliteClient",
  "__bouslaDemoPgHolder",
  "configureDemoClockInPglite",
  "data/demo/.runtime",
];

function walkJsFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      walkJsFiles(full, out);
    } else if (/\.(m?js|cjs|wasm)$/.test(entry)) {
      out.push(full);
    }
  }
  return out;
}

describe("Cloudflare Worker bundle excludes demo engine", () => {
  it("contains no PGlite, demo DB, or demo data references in .open-next", () => {
    if (!existsSync(OPEN_NEXT_DIR)) {
      // Skip only when .open-next hasn't been built yet; CI and cf:build runs verify it.
      return;
    }

    const files = walkJsFiles(OPEN_NEXT_DIR);
    expect(files.length).toBeGreaterThan(0);

    const hits: Array<{ file: string; pattern: string }> = [];
    for (const file of files) {
      if (file.endsWith(".wasm")) {
        if (file.toLowerCase().includes("pglite")) {
          hits.push({ file, pattern: "pglite.wasm" });
        }
        continue;
      }
      const content = readFileSync(file, "utf8");
      for (const pattern of FORBIDDEN_PATTERNS) {
        if (content.includes(pattern)) {
          hits.push({ file, pattern });
        }
      }
    }

    expect(hits).toEqual([]);
  });
});
