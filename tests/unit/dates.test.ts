import { describe, expect, it } from "vitest";

import {
  addDaysToDateString,
  cairoDayEndUtc,
  cairoDayStartUtc,
  cairoLocalToInstant,
  cairoWeekStartSaturday,
  formatTimeCairo,
  parseIsoDate,
  parseOptionalDateRange,
  parseSearchParamList,
  parseSearchParamString,
  resolveRange,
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

describe("parseIsoDate and optional Cairo date ranges", () => {
  it("accepts valid calendar dates and rejects invalid/malformed inputs", () => {
    expect(parseIsoDate("2026-12-22")).toBe("2026-12-22");
    expect(parseIsoDate("2024-02-29")).toBe("2024-02-29"); // leap year
    expect(parseIsoDate("2026-02-29")).toBeNull(); // non-leap year
    expect(parseIsoDate("9999-99-99")).toBeNull();
    expect(parseIsoDate("garbage")).toBeNull();
    expect(parseIsoDate(["2026-12-22"])).toBeNull();
    expect(parseIsoDate(undefined)).toBeNull();
  });

  it("computes Cairo day start/end in winter (UTC+2) and summer DST (UTC+3)", () => {
    // Winter: 2026-12-20 in Cairo is UTC+2
    expect(cairoDayStartUtc("2026-12-20").toISOString()).toBe("2026-12-19T22:00:00.000Z");
    expect(cairoDayEndUtc("2026-12-20").toISOString()).toBe("2026-12-20T21:59:59.999Z");
    // Summer DST: Egypt uses UTC+3 in July
    expect(cairoDayStartUtc("2026-07-15").toISOString()).toBe("2026-07-14T21:00:00.000Z");
    expect(cairoDayEndUtc("2026-07-15").toISOString()).toBe("2026-07-15T20:59:59.999Z");
  });

  it("handles optional bounds, equal dates, from > to, and garbage safely", () => {
    const empty = parseOptionalDateRange(undefined, undefined);
    expect(empty).toEqual({ from: null, to: null, fromUtc: null, toUtc: null, invalidRange: false });

    const onlyFrom = parseOptionalDateRange("2026-12-20", undefined);
    expect(onlyFrom.from).toBe("2026-12-20");
    expect(onlyFrom.to).toBeNull();
    expect(onlyFrom.fromUtc?.toISOString()).toBe("2026-12-19T22:00:00.000Z");
    expect(onlyFrom.toUtc).toBeNull();
    expect(onlyFrom.invalidRange).toBe(false);

    const onlyTo = parseOptionalDateRange(undefined, "2026-12-20");
    expect(onlyTo.from).toBeNull();
    expect(onlyTo.to).toBe("2026-12-20");
    expect(onlyTo.toUtc?.toISOString()).toBe("2026-12-20T21:59:59.999Z");
    expect(onlyTo.invalidRange).toBe(false);

    const equal = parseOptionalDateRange("2026-12-20", "2026-12-20");
    expect(equal.invalidRange).toBe(false);
    expect(equal.fromUtc?.toISOString()).toBe("2026-12-19T22:00:00.000Z");
    expect(equal.toUtc?.toISOString()).toBe("2026-12-20T21:59:59.999Z");

    const reversed = parseOptionalDateRange("2026-12-25", "2026-12-20");
    expect(reversed.invalidRange).toBe(true);
    expect(reversed.fromUtc).toBeNull();
    expect(reversed.toUtc).toBeNull();

    const garbage = parseOptionalDateRange("9999-99-99", "not-a-date");
    expect(garbage).toEqual({ from: null, to: null, fromUtc: null, toUtc: null, invalidRange: false });
  });

  it("safely parses string/array search params and resolveRange with malformed input", () => {
    expect(parseSearchParamString(["a", "b"])).toBe("a");
    expect(parseSearchParamList(["attended", "payment,refund"])).toEqual(["attended", "payment", "refund"]);
    const fallback = resolveRange("custom", "9999-99-99", "garbage", "2026-12-20");
    expect(fallback.fromDate).toBe("2026-12-01");
    expect(fallback.toDate).toBe("2026-12-20");
  });
});
