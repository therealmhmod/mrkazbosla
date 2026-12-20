import { describe, expect, it } from "vitest";

import {
  addDaysToDateString,
  cairoLocalToInstant,
  cairoWeekStartSaturday,
  formatTimeCairo,
} from "@/lib/dates";

describe("cairoWeekStartSaturday", () => {
  it("maps Saturday 2026-12-19 to itself", () => {
    // 2026-12-19 is a Saturday.
    expect(cairoWeekStartSaturday(new Date("2026-12-19T08:00:00Z"))).toBe("2026-12-19");
  });
  it("maps Friday evening Cairo (still Friday) to the previous Saturday", () => {
    // Fri 2026-12-18 23:30 Cairo = 21:30 UTC.
    expect(cairoWeekStartSaturday(new Date("2026-12-18T21:30:00Z"))).toBe("2026-12-12");
  });
  it("maps Saturday 00:30 Cairo to that Saturday, not the last", () => {
    // Sat 2026-12-19 00:30 Cairo (UTC+2) = Fri 22:30 UTC.
    expect(cairoWeekStartSaturday(new Date("2026-12-18T22:30:00Z"))).toBe("2026-12-19");
  });
  it("maps Sunday to the Saturday before", () => {
    expect(cairoWeekStartSaturday(new Date("2026-12-20T10:00:00Z"))).toBe("2026-12-19");
  });
});

describe("cairo local conversions", () => {
  it("adds days to a date string", () => {
    expect(addDaysToDateString("2026-12-19", 1)).toBe("2026-12-20");
    expect(addDaysToDateString("2026-12-19", -1)).toBe("2026-12-18");
  });
  it("converts Cairo wall time to the right UTC instant", () => {
    const instant = cairoLocalToInstant("2026-12-19", "14:30");
    expect(instant.toISOString()).toBe("2026-12-19T12:30:00.000Z");
    expect(formatTimeCairo(instant)).toBe("14:30");
  });
});
