import { describe, expect, it } from "vitest";

import { assignLanes, recurrenceDates } from "@/lib/appointments";
import { checkWorkingHours, weekdayOfDateString } from "@/lib/working-hours";

const hours = [
  { dayOfWeek: 6, startTime: "10:00", endTime: "16:00", isDayOff: false }, // Saturday
  { dayOfWeek: 0, startTime: "10:00", endTime: "20:00", isDayOff: false }, // Sunday
  { dayOfWeek: 5, startTime: null, endTime: null, isDayOff: true }, // Friday
];

describe("weekdayOfDateString", () => {
  it("knows 2026-12-19 is a Saturday and 2026-12-20 a Sunday", () => {
    expect(weekdayOfDateString("2026-12-19")).toBe(6);
    expect(weekdayOfDateString("2026-12-20")).toBe(0);
    expect(weekdayOfDateString("2026-12-18")).toBe(5);
  });
});

describe("checkWorkingHours", () => {
  it("accepts a slot inside the Saturday window", () => {
    expect(checkWorkingHours(hours, "2026-12-19", "14:00", "15:00")).toEqual({ ok: true });
  });
  it("rejects Friday as day off", () => {
    expect(checkWorkingHours(hours, "2026-12-18", "14:00", "15:00")).toEqual({
      ok: false,
      reason: "day_off",
    });
  });
  it("rejects slots starting before or ending after the window", () => {
    expect(checkWorkingHours(hours, "2026-12-19", "09:00", "10:00")).toEqual({
      ok: false,
      reason: "outside_hours",
    });
    expect(checkWorkingHours(hours, "2026-12-19", "15:30", "16:30")).toEqual({
      ok: false,
      reason: "outside_hours",
    });
  });
  it("accepts a start exactly at the window open when stored times carry seconds", () => {
    const withSeconds = [
      { dayOfWeek: 2, startTime: "10:00:00", endTime: "16:00:00", isDayOff: false },
    ];
    expect(checkWorkingHours(withSeconds, "2026-12-22", "10:00", "11:00")).toEqual({ ok: true });
  });
  it("allows Sunday evening before the 20:00 close", () => {
    expect(checkWorkingHours(hours, "2026-12-20", "18:00", "19:00")).toEqual({ ok: true });
  });
});

describe("recurrenceDates", () => {
  it("generates weekly Cairo dates across a month boundary", () => {
    expect(recurrenceDates("2026-12-19", 3)).toEqual(["2026-12-19", "2026-12-26", "2027-01-02"]);
  });
  it("clamps counts", () => {
    expect(recurrenceDates("2026-12-19", 0)).toEqual(["2026-12-19"]);
    expect(recurrenceDates("2026-12-19", 999).length).toBe(52);
  });
});

describe("assignLanes", () => {
  it("puts overlapping appointments side by side and sequential ones in one lane", () => {
    const laned = assignLanes([
      { id: "a", startMinutes: 600, endMinutes: 660 },
      { id: "b", startMinutes: 630, endMinutes: 690 },
      { id: "c", startMinutes: 720, endMinutes: 780 },
    ]);
    const byId = Object.fromEntries(laned.map((l) => [l.id, l]));
    expect(byId.a?.lane).toBe(0);
    expect(byId.b?.lane).toBe(1);
    expect(byId.b?.laneCount).toBe(2);
    expect(byId.c?.lane).toBe(0);
    expect(byId.c?.laneCount).toBe(1);
  });
});
