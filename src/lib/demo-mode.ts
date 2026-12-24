/**
 * Demo mode detection and production-safety guards.
 *
 * HARD RULES:
 * - Demo mode is OFF unless DEMO_MODE=1 is explicitly set.
 * - Demo mode MUST REFUSE to run in Cloudflare Workers, when APP_ENV=production,
 *   or when any real database/auth URL or Worker binding is present.
 * - Zero external dependencies so this module is safe in Edge middleware,
 *   Server Components, and unit tests.
 */

export function isDemoMode(): boolean {
  return process.env.DEMO_MODE === "1";
}

export function isDemoBannerEnabled(): boolean {
  return isDemoMode() && process.env.DEMO_BANNER !== "0";
}

/**
 * Optional frozen Cairo date (YYYY-MM-DD) for reproducible demo recordings.
 * Ignored outside demo mode.
 */
export function getDemoTodayOverride(): string | null {
  if (!isDemoMode()) return null;
  const raw = process.env.DEMO_TODAY?.trim();
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const [y, m, d] = raw.split("-").map(Number);
  const probe = new Date(Date.UTC(y, m - 1, d));
  if (
    probe.getUTCFullYear() !== y ||
    probe.getUTCMonth() !== m - 1 ||
    probe.getUTCDate() !== d
  ) {
    return null;
  }
  return raw;
}

/** Detect Cloudflare Workers / workerd / Pages runtime. */
export function isCloudflareWorkersRuntime(): boolean {
  if (typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers") {
    return true;
  }
  if (typeof (globalThis as Record<string, unknown>).WebSocketPair !== "undefined") {
    return true;
  }
  if (process.env.CF_PAGES === "1" || process.env.CLOUDFLARE === "1") {
    return true;
  }
  return false;
}

const FORBIDDEN_ENV_IN_DEMO = [
  "DATABASE_URL",
  "DATABASE_URL_UNPOOLED",
  "TEST_DATABASE_URL",
  "NEON_AUTH_BASE_URL",
  "NEON_REALTIME_URL",
] as const;

const FORBIDDEN_BINDINGS_IN_DEMO = [
  "ASSETS",
  "HYPERDRIVE",
  "DATABASE_URL",
  "DATABASE_URL_UNPOOLED",
  "NEON_AUTH_BASE_URL",
] as const;

/**
 * Refuse to run demo mode if we detect Cloudflare Workers, production env,
 * or any real database/auth connection string or Worker binding.
 */
export function assertDemoModeSafe(bindings?: Record<string, unknown> | null): void {
  if (!isDemoMode()) return;

  if (isCloudflareWorkersRuntime()) {
    throw new Error(
      "DEMO_MODE_REFUSED: Demo mode cannot run inside the Cloudflare Workers runtime.",
    );
  }

  if (process.env.APP_ENV === "production") {
    throw new Error("DEMO_MODE_REFUSED: Demo mode cannot run when APP_ENV=production.");
  }

  if (bindings) {
    if (bindings.APP_ENV === "production") {
      throw new Error(
        "DEMO_MODE_REFUSED: Demo mode cannot run with production Cloudflare bindings.",
      );
    }
    for (const key of FORBIDDEN_BINDINGS_IN_DEMO) {
      const val = bindings[key];
      if (val !== undefined && val !== null && val !== "") {
        throw new Error(
          `DEMO_MODE_REFUSED: Demo mode refused because Cloudflare binding "${key}" is present.`,
        );
      }
    }
  }

  for (const key of FORBIDDEN_ENV_IN_DEMO) {
    const val = process.env[key];
    if (typeof val === "string" && val.trim().length > 0) {
      throw new Error(
        `DEMO_MODE_REFUSED: Demo mode refused because "${key}" is set. Demo mode must never connect to Neon or an external database.`,
      );
    }
  }
}
