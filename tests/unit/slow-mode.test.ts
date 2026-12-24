import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { getSlowModeMs } from "@/lib/slow-mode";

const env = process.env as Record<string, string | undefined>;
const KEYS = [
  "SLOW_MODE_MS",
  "DEMO_LATENCY_MS",
  "NODE_ENV",
  "APP_ENV",
  "DEMO_MODE",
  "ALLOW_TEST_SLOW_MODE",
  "CF_PAGES",
  "CLOUDFLARE",
] as const;
const SAVED: Record<string, string | undefined> = {};

beforeEach(() => {
  for (const k of KEYS) {
    SAVED[k] = env[k];
    delete env[k];
  }
});

afterEach(() => {
  for (const k of KEYS) {
    if (SAVED[k] === undefined) delete env[k];
    else env[k] = SAVED[k];
  }
});

describe("slow-mode production guards", () => {
  it("returns 0 when SLOW_MODE_MS is unset", () => {
    env.NODE_ENV = "development";
    expect(getSlowModeMs()).toBe(0);
  });

  it("is active in development and local demo mode (including DEMO_LATENCY_MS)", () => {
    env.SLOW_MODE_MS = "800";
    env.NODE_ENV = "development";
    expect(getSlowModeMs()).toBe(800);

    delete env.SLOW_MODE_MS;
    env.DEMO_LATENCY_MS = "600";
    // Ignored outside DEMO_MODE=1 even in development
    expect(getSlowModeMs()).toBe(0);

    env.NODE_ENV = "production";
    env.DEMO_MODE = "1";
    env.APP_ENV = "demo";
    expect(getSlowModeMs()).toBe(600);
  });

  it("is IMPOSSIBLE to activate in production Node or APP_ENV=production or Workers", () => {
    env.SLOW_MODE_MS = "3000";

    // Plain production build without DEMO_MODE
    env.NODE_ENV = "production";
    expect(getSlowModeMs()).toBe(0);

    // APP_ENV=production (wrangler.jsonc) even if DEMO_MODE or ALLOW_TEST_SLOW_MODE is set
    env.APP_ENV = "production";
    env.DEMO_MODE = "1";
    env.ALLOW_TEST_SLOW_MODE = "1";
    expect(getSlowModeMs()).toBe(0);
    delete env.APP_ENV;

    // Cloudflare Workers runtime
    const g = globalThis as Record<string, unknown>;
    g.WebSocketPair = function FakeWs() {};
    try {
      expect(getSlowModeMs()).toBe(0);
    } finally {
      delete g.WebSocketPair;
    }

    env.CF_PAGES = "1";
    expect(getSlowModeMs()).toBe(0);
  });

  it("caps excessive delays to 25000ms", () => {
    env.NODE_ENV = "development";
    env.SLOW_MODE_MS = "999999";
    expect(getSlowModeMs()).toBe(25_000);
  });
});
