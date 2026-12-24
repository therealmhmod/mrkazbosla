import { getBindings } from "@/lib/cloudflare";
import { isCloudflareWorkersRuntime, isDemoMode } from "@/lib/demo-mode";

const MAX_SLOW_MODE_MS = 25_000;

/**
 * Returns the artificial slow-mode delay in milliseconds for DEV / DEMO / TEST
 * environments ONLY.
 *
 * HARD PRODUCTION GUARD:
 * - Always returns 0 in Cloudflare Workers / workerd.
 * - Always returns 0 when APP_ENV === "production" (set in wrangler.jsonc).
 * - Always returns 0 when NODE_ENV === "production" unless running locally in
 *   explicit demo mode (DEMO_MODE=1) or local test harness (ALLOW_TEST_SLOW_MODE=1).
 */
export function getSlowModeMs(): number {
  if (isCloudflareWorkersRuntime()) return 0;

  const bindings = getBindings();
  if (bindings?.APP_ENV === "production" || bindings?.ASSETS != null) return 0;
  if (process.env.APP_ENV === "production") return 0;

  const isProdNode = process.env.NODE_ENV === "production";
  const allowedInLocalProd = isDemoMode() || process.env.ALLOW_TEST_SLOW_MODE === "1";
  if (isProdNode && !allowedInLocalProd) return 0;

  // Demo-only presenter latency (DEMO_LATENCY_MS) is only honored when DEMO_MODE=1.
  const demoLatency = isDemoMode() ? process.env.DEMO_LATENCY_MS?.trim() : undefined;
  const raw = demoLatency || process.env.SLOW_MODE_MS?.trim();
  if (!raw) return 0;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return 0;
  return Math.min(parsed, MAX_SLOW_MODE_MS);
}

/** Await the configured DEV/TEST-ONLY slow-mode delay; instant no-op in production. */
export async function maybeSlowModeDelay(): Promise<void> {
  const ms = getSlowModeMs();
  if (ms <= 0) return;
  await new Promise<void>((resolve) => setTimeout(resolve, ms));
}
