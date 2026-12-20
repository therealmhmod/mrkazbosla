import { addDaysToDateString } from "@/lib/dates";

/** Weekly recurrence on the same Cairo wall-clock day/time (DST-safe). */
export function recurrenceDates(firstDate: string, weeks: number): string[] {
  const count = Math.max(1, Math.min(52, Math.floor(weeks)));
  return Array.from({ length: count }, (_, i) => addDaysToDateString(firstDate, i * 7));
}

/** Add minutes to an HH:mm wall-clock string (same Cairo date arithmetic). */
export function addMinutesToTime(time: string, minutes: number): string {
  const [h, m] = time.split(":").map(Number);
  const total = (h ?? 0) * 60 + (m ?? 0) + minutes;
  const hh = String(Math.floor(total / 60) % 24).padStart(2, "0");
  const mm = String(total % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

export type LaneAppointment<T> = T & {
  startMinutes: number;
  endMinutes: number;
};

export type LanedAppointment<T> = LaneAppointment<T> & { lane: number; laneCount: number };

/**
 * Assign display lanes to overlapping appointments (port of the index-v3
 * lanes algorithm): appointments overlapping in time sit side by side.
 */
export function assignLanes<T extends object>(items: Array<LaneAppointment<T>>): Array<LanedAppointment<T>> {
  const sorted = [...items].sort((a, b) => a.startMinutes - b.startMinutes || a.endMinutes - b.endMinutes);
  const out: Array<LanedAppointment<T>> = [];
  let group: Array<LanedAppointment<T>> = [];
  let laneEnds: number[] = [];
  let groupEnd = -1;

  const flush = () => {
    const n = group.length ? Math.max(...group.map((g) => g.lane)) + 1 : 1;
    for (const item of group) item.laneCount = n;
    group = [];
    laneEnds = [];
    groupEnd = -1;
  };

  for (const item of sorted) {
    if (group.length && item.startMinutes >= groupEnd) flush();
    let lane = laneEnds.findIndex((end) => end <= item.startMinutes);
    if (lane < 0) {
      lane = laneEnds.length;
      laneEnds.push(0);
    }
    laneEnds[lane] = item.endMinutes;
    const laned = { ...item, lane, laneCount: 1 };
    group.push(laned);
    out.push(laned);
    groupEnd = Math.max(groupEnd, item.endMinutes);
  }
  flush();
  return out;
}
