import { describe, expect, it } from "vitest";

import { ActionTimeoutError, runWithTimeout, withActionTimeout } from "@/lib/action-timeout";
import { ar } from "@/lib/i18n/ar";

describe("loading & timeout primitives", () => {
  it("resolves fast actions normally", async () => {
    const res = await runWithTimeout(async () => ({ ok: true as const, data: 42 }), 500);
    expect(res).toEqual({ ok: true, data: 42 });
  });

  it("times out hung promises with Arabic timeout message", async () => {
    const never = () => new Promise<{ ok: true }>(() => {});
    const res = await runWithTimeout(never, 50);
    expect(res).toEqual({ ok: false, error: ar.loading.timeoutError });
  });

  it("rejects with ActionTimeoutError in withActionTimeout", async () => {
    await expect(withActionTimeout(new Promise(() => {}), 40)).rejects.toBeInstanceOf(
      ActionTimeoutError,
    );
  });

  it("maps thrown network errors to Arabic networkError", async () => {
    const res = await runWithTimeout(async () => {
      throw new TypeError("Failed to fetch");
    }, 500);
    expect(res).toEqual({ ok: false, error: ar.loading.networkError });
  });
});
