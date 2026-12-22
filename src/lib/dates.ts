import { formatInTimeZone, fromZonedTime, toZonedTime } from "date-fns-tz";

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

export type DateRange = {
  fromDate: string; // yyyy-MM-dd (inclusive, Cairo)
  toDate: string; // yyyy-MM-dd (inclusive, Cairo)
  fromInstant: Date;
  toExclusive: Date;
};

/** Resolve week/month/custom presets to Cairo date ranges. */
export function resolveRange(
  preset: string,
  customFrom?: string,
  customTo?: string,
  today: string = todayCairo(),
): DateRange {
  let fromDate: string;
  let toDate: string;
  if (preset === "week") {
    fromDate = cairoWeekStartSaturday(cairoLocalToInstant(today, "12:00"));
    toDate = addDaysToDateString(fromDate, 6);
  } else if (preset === "custom" && customFrom && customTo && customFrom <= customTo) {
    fromDate = customFrom;
    toDate = customTo;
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

/** Current Cairo calendar date as yyyy-MM-dd. */
export function todayCairo(now: Date = new Date()): string {
  return formatInTimeZone(now, CAIRO_TIME_ZONE, "yyyy-MM-dd");
}
