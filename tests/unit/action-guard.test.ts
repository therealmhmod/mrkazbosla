import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { withStaffAction } from "@/lib/server-action";

const schema = z.object({ name: z.string().min(2) });

describe("withStaffAction guard", () => {
  it("rejects unauthenticated calls without running the handler", async () => {
    const handler = vi.fn(async () => ({ id: "x" }));
    const result = await withStaffAction(schema, { name: "valid" }, handler, async () => null);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("تسجيل الدخول");
    expect(handler).not.toHaveBeenCalled();
  });

  it("returns Arabic field errors for invalid input", async () => {
    const handler = vi.fn(async () => ({ id: "x" }));
    const result = await withStaffAction(
      schema,
      { name: "" },
      handler,
      async () => ({ id: "u1", email: "staff@example.com", name: "Staff" }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.fieldErrors?.name).toBeTruthy();
    expect(handler).not.toHaveBeenCalled();
  });
});
