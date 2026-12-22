import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const APP_DIR = join(process.cwd(), "src", "app");

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else if (entry === "page.tsx" || entry === "route.ts") out.push(full);
  }
  return out;
}

function read(file: string): string {
  return readFileSync(file, "utf8");
}

/**
 * Route inventory: every page under (app) is covered by the (app) layout's
 * requireStaffOrRedirect, and every API route handler must reference the
 * auth guard (requireStaff / getStaffUser / getAuth for the auth proxy).
 * New routes that forget the guard fail this test.
 */
describe("route inventory requires auth guards", () => {
  const files = walk(APP_DIR).map((f) => relative(APP_DIR, f).replace(/\\/g, "/"));

  it("finds app pages and API routes", () => {
    expect(files.some((f) => f.startsWith("(app)/"))).toBe(true);
    expect(files.some((f) => f.startsWith("api/auth/"))).toBe(true);
  });

  it("(app) layout validates the session with requireStaff", () => {
    const layout = read(join(APP_DIR, "(app)/layout.tsx"));
    expect(layout).toContain("requireStaffOrRedirect");
  });

  it("every API route references an auth guard", () => {
    const apiRoutes = files.filter((f) => f.startsWith("api/") && f.endsWith("route.ts"));
    // The Managed Auth proxy and the static-404 catch-all are the only
    // public-by-design API surfaces (the catch-all touches no data).
    const guarded = apiRoutes.filter(
      (f) => !f.startsWith("api/auth/") && !f.startsWith("api/[...rest]/"),
    );
    for (const route of guarded) {
      const content = read(join(APP_DIR, route));
      const hasGuard =
        content.includes("requireStaff") ||
        content.includes("getStaffUser") ||
        content.includes("getAuth()");
      expect(hasGuard, `${route} must call requireStaff/getStaffUser`).toBe(true);
    }
  });

  it("every server-actions module goes through withStaffAction", () => {
    const actionsDir = join(process.cwd(), "src", "server", "actions");
    const files = readdirSync(actionsDir).filter((f) => f.endsWith(".ts"));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const content = read(join(actionsDir, file));
      expect(content, `${file} must use withStaffAction`).toContain("withStaffAction");
    }
  });

  it("no console logging of sensitive fields in src", () => {
    const roots = [join(process.cwd(), "src")];
    const sensitive = /\b(fullName|caseSummary|guardianName|guardianPhone|whatsappPhone|password|sessionToken|cookieSecret)\b/;
    const offenders: string[] = [];
    const stack = [...roots];
    while (stack.length) {
      const dir = stack.pop() as string;
      for (const entry of readdirSync(dir)) {
        const full = join(dir, entry);
        if (statSync(full).isDirectory()) stack.push(full);
        else if (/\.(ts|tsx)$/.test(entry)) {
          for (const line of read(full).split(/\r?\n/)) {
            if (/console\.(log|warn|error|info|debug)/.test(line) && sensitive.test(line)) {
              offenders.push(`${relative(process.cwd(), full)}: ${line.trim().slice(0, 120)}`);
            }
          }
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it("no dangerouslySetInnerHTML anywhere in app/components", () => {
    const roots = [join(process.cwd(), "src", "app"), join(process.cwd(), "src", "components")];
    const offenders: string[] = [];
    for (const root of roots) {
      const stack = [root];
      while (stack.length) {
        const dir = stack.pop() as string;
        for (const entry of readdirSync(dir)) {
          const full = join(dir, entry);
          if (statSync(full).isDirectory()) stack.push(full);
          else if (/\.(ts|tsx)$/.test(entry) && read(full).includes("dangerouslySetInnerHTML")) {
            offenders.push(relative(process.cwd(), full));
          }
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});
