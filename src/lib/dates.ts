import { formatInTimeZone, fromZonedTime, toZonedTime } from "date-fns-tz";

import { getDemoTodayOverride } from "@/lib/demo-mode";

export const CAIRO_TIME_ZONE = "Africa/Cairo";

/** Long Arabic date in Cairo, e.g. "السبت 19 ديسمبر 2026" (Western digits). */
export function formatArabicDateLong(date: Date): string {
  return new Intl.DateTimeFormat("ar-EG-u-nu-latn", {
    timeZone: CAIRO_TIME_ZONE,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

/** Format an instant in Africa/Cairo, e.g. "19/12/2026". */
export function formatDateCairo(date: Date): string {
  return formatInTimeZone(date, CAIRO_TIME_ZONE, "dd/MM/yyyy");
}

/** Format an instant's Cairo wall-clock time, e.g. "14:30". */
export function formatTimeCairo(date: Date): string {
  return formatInTimeZone(date, CAIRO_TIME_ZONE, "HH:mm");
}

/**
 * The Saturday (week start in the Bousla center) of the Cairo calendar week
 * containing `date`, as a yyyy-MM-dd date string in Africa/Cairo.
 * Sunday=0 ... Saturday=6 in Cairo local time; days since Saturday = (dow+1)%7.
 */
export function cairoWeekStartSaturday(date: Date): string {
  const zoned = toZonedTime(date, CAIRO_TIME_ZONE);
  const daysSinceSaturday = (zoned.getDay() + 1) % 7;
  zoned.setDate(zoned.getDate() - daysSinceSaturday);
  return formatInTimeZone(zoned, CAIRO_TIME_ZONE, "yyyy-MM-dd");
}

/** Add whole days to a yyyy-MM-dd Cairo date string. */
export function addDaysToDateString(dateString: string, days: number): string {
  const zoned = fromZonedTime(`${dateString}T12:00:00`, CAIRO_TIME_ZONE);
  zoned.setDate(zoned.getDate() + days);
  return formatInTimeZone(zoned, CAIRO_TIME_ZONE, "yyyy-MM-dd");
}

/**
 * Combine a Cairo local date (yyyy-MM-dd) and time (HH:mm) into a UTC instant.
 * DST-safe via date-fns-tz zone conversion.
 */
export function cairoLocalToInstant(dateString: string, timeString: string): Date {
  return fromZonedTime(`${dateString}T${timeString}:00`, CAIRO_TIME_ZONE);
}

/** Cairo calendar date (yyyy-MM-dd) of an instant. */
export function cairoDateString(date: Date): string {
  return formatInTimeZone(date, CAIRO_TIME_ZONE, "yyyy-MM-dd");
}

/** Extract a single string from Next.js searchParams (never crashes on string[]). */
export function parseSearchParamString(raw: unknown): string {
  if (typeof raw === "string") return raw.trim();
  if (Array.isArray(raw) && typeof raw[0] === "string") return raw[0].trim();
  return "";
}

/** Extract a comma-separated or repeated list from Next.js searchParams safely. */
export function parseSearchParamList(raw: unknown): string[] {
  const parts = Array.isArray(raw) ? raw : typeof raw === "string" ? [raw] : [];
  return parts
    .flatMap((item) => (typeof item === "string" ? item.split(",") : []))
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Strictly parse a YYYY-MM-DD calendar date. Rejects arrays, garbage, and
 * non-existent dates like 9999-99-99 or 2026-02-30.
 */
export function parseIsoDate(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const s = raw.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }
  return s;
}

/** Start of a Cairo calendar day (00:00:00.000 Africa/Cairo) as a UTC Date. DST-safe. */
export function cairoDayStartUtc(dateString: string): Date {
  return fromZonedTime(`${dateString}T00:00:00.000`, CAIRO_TIME_ZONE);
}

/**
 * End of a Cairo calendar day (23:59:59.999 Africa/Cairo) as a UTC Date. DST-safe:
 * computed as (start of next Cairo day) - 1ms so DST transitions never miss or spill.
 */
export function cairoDayEndUtc(dateString: string): Date {
  const nextDay = addDaysToDateString(dateString, 1);
  return new Date(fromZonedTime(`${nextDay}T00:00:00.000`, CAIRO_TIME_ZONE).getTime() - 1);
}

export type OptionalDateRange = {
  from: string | null;
  to: string | null;
  fromUtc: Date | null;
  toUtc: Date | null;
  invalidRange: boolean;
};

/**
 * Parse optional from/to YYYY-MM-DD params into Africa/Cairo UTC bounds.
 * - Garbage input is ignored safely (treated as null).
 * - If both are valid and from > to, sets invalidRange=true and leaves UTC bounds null.
 */
export function parseOptionalDateRange(rawFrom: unknown, rawTo: unknown): OptionalDateRange {
  const from = parseIsoDate(rawFrom);
  const to = parseIsoDate(rawTo);
  if (from && to && from > to) {
    return { from, to, fromUtc: null, toUtc: null, invalidRange: true };
  }
  return {
    from,
    to,
    fromUtc: from ? cairoDayStartUtc(from) : null,
    toUtc: to ? cairoDayEndUtc(to) : null,
    invalidRange: false,
  };
}

export type DateRange = {
  fromDate: string; // yyyy-MM-dd (inclusive, Cairo)
  toDate: string; // yyyy-MM-dd (inclusive, Cairo)
  fromInstant: Date;
  toExclusive: Date;
};

/** Resolve week/month/custom presets to Cairo date ranges (never throws on malformed input). */
export function resolveRange(
  preset: string,
  customFrom?: unknown,
  customTo?: unknown,
  todayRaw: string = todayCairo(),
): DateRange {
  const today = parseIsoDate(todayRaw) ?? todayCairo();
  const validFrom = parseIsoDate(customFrom);
  const validTo = parseIsoDate(customTo);
  let fromDate: string;
  let toDate: string;
  if (preset === "week") {
    fromDate = cairoWeekStartSaturday(cairoLocalToInstant(today, "12:00"));
    toDate = addDaysToDateString(fromDate, 6);
  } else if (preset === "custom" && validFrom && validTo && validFrom <= validTo) {
    fromDate = validFrom;
    toDate = validTo;
  } else {
    fromDate = `${today.slice(0, 7)}-01`;
    toDate = today;
  }
  return {
    fromDate,
    toDate,
    fromInstant: cairoLocalToInstant(fromDate, "00:00"),
    toExclusive: cairoLocalToInstant(addDaysToDateString(toDate, 1), "00:00"),
  };
}

/**
 * Current instant, or when DEMO_MODE=1 & DEMO_TODAY=YYYY-MM-DD is set,
 * that frozen Cairo date paired with the current Cairo wall-clock time.
 */
export function nowDate(): Date {
  const realNow = new Date();
  const demoToday = getDemoTodayOverride();
  if (!demoToday) return realNow;
  const timePart = formatInTimeZone(realNow, CAIRO_TIME_ZONE, "HH:mm:ss");
  return fromZonedTime(`${demoToday}T${timePart}`, CAIRO_TIME_ZONE);
}

/** Current Cairo calendar date as yyyy-MM-dd (respects DEMO_TODAY in demo mode). */
export function todayCairo(now?: Date): string {
  if (now !== undefined) {
    return formatInTimeZone(now, CAIRO_TIME_ZONE, "yyyy-MM-dd");
  }
  const demoToday = getDemoTodayOverride();
  if (demoToday) return demoToday;
  return formatInTimeZone(new Date(), CAIRO_TIME_ZONE, "yyyy-MM-dd");
}
