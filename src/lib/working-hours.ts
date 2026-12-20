export type DayHours = {
  dayOfWeek: number; // 0=Sunday .. 6=Saturday (Cairo calendar date)
  startTime: string | null; // HH:mm
  endTime: string | null; // HH:mm
  isDayOff: boolean;
};

/** Weekday (0=Sunday..6=Saturday) of a yyyy-MM-dd calendar date. */
export function weekdayOfDateString(dateString: string): number {
  const [y, m, d] = dateString.split("-").map(Number);
  return new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1)).getUTCDay();
}

export type WorkingHoursCheck =
  | { ok: true }
  | { ok: false; reason: "day_off" | "outside_hours" | "missing_hours" };

/**
 * Is [startTime, endTime) (HH:mm Cairo wall-clock) inside the specialist's
 * working window for that calendar date? String comparison is valid for
 * zero-padded HH:mm values.
 */
export function checkWorkingHours(
  hours: DayHours[],
  dateString: string,
  startTime: string,
  endTime: string,
): WorkingHoursCheck {
  const dow = weekdayOfDateString(dateString);
  const row = hours.find((h) => h.dayOfWeek === dow);
  if (!row) return { ok: false, reason: "missing_hours" };
  if (row.isDayOff) return { ok: false, reason: "day_off" };
  if (!row.startTime || !row.endTime) return { ok: false, reason: "missing_hours" };
  // Postgres time columns come back as HH:mm:ss — compare at HH:mm precision
  // so a start exactly at the window open is accepted.
  const windowStart = row.startTime.slice(0, 5);
  const windowEnd = row.endTime.slice(0, 5);
  if (startTime < windowStart || endTime > windowEnd) {
    return { ok: false, reason: "outside_hours" };
  }
  return { ok: true };
}

/** Next HH:mm slots on the same date that fit the working window. */
export function suggestSlots(
  hours: DayHours[],
  dateString: string,
  startTime: string,
  durationMinutes: number,
  count = 2,
): string[] {
  const dow = weekdayOfDateString(dateString);
  const row = hours.find((h) => h.dayOfWeek === dow);
  if (!row || row.isDayOff || !row.startTime || !row.endTime) return [];
  const toMinutes = (t: string) => {
    const [h, m] = t.split(":").map(Number);
    return (h ?? 0) * 60 + (m ?? 0);
  };
  const windowEnd = toMinutes(row.endTime);
  const suggestions: string[] = [];
  for (let cursor = Math.max(toMinutes(startTime) + 30, toMinutes(row.startTime)); cursor + durationMinutes <= windowEnd; cursor += 30) {
    const hh = String(Math.floor(cursor / 60)).padStart(2, "0");
    const mm = String(cursor % 60).padStart(2, "0");
    suggestions.push(`${hh}:${mm}`);
    if (suggestions.length >= count) break;
  }
  return suggestions;
}
