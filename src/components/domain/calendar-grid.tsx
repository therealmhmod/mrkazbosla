import Link from "next/link";

import { assignLanes } from "@/lib/appointments";
import { cairoDateString, formatTimeCairo } from "@/lib/dates";
import { ar } from "@/lib/i18n/ar";
import { cn } from "@/lib/utils";

export type CalendarAppointment = {
  id: string;
  clientName: string;
  specialistId: string;
  specialistName: string;
  specialistColor: string;
  serviceName: string;
  status: string;
  startsAt: Date;
  endsAt: Date;
};

const GRID_START_HOUR = 9;
const GRID_END_HOUR = 21;
const ROW_HEIGHT = 56;

function timeToMinutes(date: Date): number {
  const [h, m] = formatTimeCairo(date).split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

function minutesToLabel(minutes: number): string {
  const hh = String(Math.floor(minutes / 60)).padStart(2, "0");
  const mm = String(minutes % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

const STATUS_DOT: Record<string, string> = {
  attended: "#15803D",
  scheduled: "#1D4ED8",
  no_show: "#B91C1C",
  cancelled: "#78716C",
  rescheduled: "#78716C",
};

type BlockProps = {
  appt: CalendarAppointment;
  lane: number;
  laneCount: number;
  selected: boolean;
  href: string;
};

function AppointmentBlock({ appt, lane, laneCount, selected, href }: BlockProps) {
  const start = Math.max(timeToMinutes(appt.startsAt), GRID_START_HOUR * 60);
  const end = Math.min(timeToMinutes(appt.endsAt), GRID_END_HOUR * 60);
  const top = ((start - GRID_START_HOUR * 60) / 60) * ROW_HEIGHT + 2;
  const height = Math.max(26, ((end - start) / 60) * ROW_HEIGHT - 4);
  const cancelled = appt.status === "cancelled" || appt.status === "rescheduled";
  const widthPct = 100 / laneCount;
  return (
    <Link
      href={href}
      aria-current={selected ? "true" : undefined}
      className={cn(
        "absolute block rounded-lg border px-2 py-1.5 overflow-hidden text-xs leading-snug transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50",
        selected && "ring-2 ring-primary",
        cancelled && "opacity-60",
      )}
      style={{
        insetInlineStart: `calc(${lane * widthPct}% + 2px)`,
        width: `calc(${widthPct}% - 4px)`,
        top,
        height,
        background: `${appt.specialistColor}14`,
        borderColor: `${appt.specialistColor}40`,
      }}
    >
      <span className="flex items-center gap-1.5">
        <span
          className="w-2 h-2 rounded-full shrink-0"
          style={{ background: STATUS_DOT[appt.status] ?? "#78716C" }}
          aria-hidden="true"
        />
        <span className={cn("font-semibold text-ink truncate", cancelled && "line-through")}>
          {appt.clientName}
        </span>
      </span>
      <span className="block text-muted truncate mt-0.5">{appt.serviceName}</span>
      {height > 50 ? (
        <span className="block text-muted mt-0.5" dir="ltr">
          {minutesToLabel(timeToMinutes(appt.startsAt))}–{minutesToLabel(timeToMinutes(appt.endsAt))}
        </span>
      ) : null}
    </Link>
  );
}

function TimeAxis() {
  const hours = Array.from({ length: GRID_END_HOUR - GRID_START_HOUR + 1 }, (_, i) => GRID_START_HOUR + i);
  return (
    <div className="relative" aria-hidden="true">
      {hours.map((h) => (
        <div key={h} className="text-xs text-muted text-center -translate-y-2" style={{ height: ROW_HEIGHT }} dir="ltr">
          {String(h).padStart(2, "0")}:00
        </div>
      ))}
    </div>
  );
}

function GridLines() {
  const rows = GRID_END_HOUR - GRID_START_HOUR;
  return (
    <>
      {Array.from({ length: rows }).flatMap((_, i) => [
        <div key={`a${i}`} className="absolute inset-x-0 border-t border-line" style={{ top: i * ROW_HEIGHT }} />,
        <div key={`b${i}`} className="absolute inset-x-0 border-t border-dashed border-line/60" style={{ top: i * ROW_HEIGHT + ROW_HEIGHT / 2 }} />,
      ])}
    </>
  );
}

export function WeekGrid({
  days,
  appointments,
  selectedId,
  hrefForAppointment,
  hrefForNewSlot,
}: {
  days: Array<{ dateString: string; label: string; dayNumber: string; isToday: boolean }>;
  appointments: CalendarAppointment[];
  selectedId?: string;
  hrefForAppointment: (id: string) => string;
  hrefForNewSlot: (date: string, time: string) => string;
}) {
  const gridHeight = (GRID_END_HOUR - GRID_START_HOUR) * ROW_HEIGHT;
  return (
    <div className="overflow-x-auto">
      <div className="min-w-[820px]">
        <div className="grid border-b border-line" style={{ gridTemplateColumns: "64px repeat(6,1fr)" }}>
          <div />
          {days.map((day) => (
            <div
              key={day.dateString}
              className={cn("px-3 py-3 text-center border-s border-line", day.isToday && "bg-primary-50")}
            >
              <p className="text-xs text-muted">{day.label}</p>
              <p className={cn("text-lg font-semibold", day.isToday ? "text-primary-700" : "text-ink")}>
                <span dir="ltr">{day.dayNumber}</span>
              </p>
            </div>
          ))}
        </div>
        <div className="grid pt-2" style={{ gridTemplateColumns: "64px repeat(6,1fr)" }}>
          <TimeAxis />
          {days.map((day) => {
            const dayAppts = appointments
              .filter((a) => cairoDateString(a.startsAt) === day.dateString)
              .map((a) => ({ ...a, startMinutes: timeToMinutes(a.startsAt), endMinutes: timeToMinutes(a.endsAt) }));
            const laned = assignLanes(dayAppts);
            return (
              <div key={day.dateString} className={cn("relative border-s border-line", day.isToday && "bg-primary-50/30")} style={{ height: gridHeight }}>
                <GridLines />
                {Array.from({ length: GRID_END_HOUR - GRID_START_HOUR }).map((_, i) => {
                  const hh = String(GRID_START_HOUR + i).padStart(2, "0");
                  return (
                    <Link
                      key={hh}
                      href={hrefForNewSlot(day.dateString, `${hh}:00`)}
                      aria-label={`${ar.calendar.emptySlot} ${day.label} ${hh}:00`}
                      className="absolute inset-x-0 group hover:bg-primary-50/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                      style={{ top: i * ROW_HEIGHT, height: ROW_HEIGHT }}
                    >
                      <span className="hidden group-hover:flex items-center justify-center h-full text-primary-700 text-xs">
                        {ar.calendar.newAppointment}
                      </span>
                    </Link>
                  );
                })}
                {laned.map((a) => (
                  <AppointmentBlock
                    key={a.id}
                    appt={a}
                    lane={a.lane}
                    laneCount={a.laneCount}
                    selected={selectedId === a.id}
                    href={hrefForAppointment(a.id)}
                  />
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function DayGrid({
  dateString,
  specialists,
  appointments,
  selectedId,
  hrefForAppointment,
  hrefForNewSlot,
}: {
  dateString: string;
  specialists: Array<{ id: string; name: string; specialty: string; color: string }>;
  appointments: CalendarAppointment[];
  selectedId?: string;
  hrefForAppointment: (id: string) => string;
  hrefForNewSlot: (date: string, time: string) => string;
}) {
  const gridHeight = (GRID_END_HOUR - GRID_START_HOUR) * ROW_HEIGHT;
  void dateString;
  return (
    <div className="overflow-x-auto">
      <div className="min-w-[720px]">
        <div className="grid border-b border-line" style={{ gridTemplateColumns: `64px repeat(${specialists.length},1fr)` }}>
          <div />
          {specialists.map((s) => (
            <div key={s.id} className="flex items-center justify-center gap-2 px-3 py-3 border-s border-line">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: s.color }} aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-ink">{s.name}</p>
                <p className="text-xs text-muted">{s.specialty}</p>
              </div>
            </div>
          ))}
        </div>
        <div className="grid pt-2" style={{ gridTemplateColumns: `64px repeat(${specialists.length},1fr)` }}>
          <TimeAxis />
          {specialists.map((s) => {
            const appts = appointments
              .filter((a) => a.specialistId === s.id)
              .map((a) => ({ ...a, startMinutes: timeToMinutes(a.startsAt), endMinutes: timeToMinutes(a.endsAt) }));
            const laned = assignLanes(appts);
            return (
              <div key={s.id} className="relative border-s border-line" style={{ height: gridHeight }}>
                <GridLines />
                {Array.from({ length: GRID_END_HOUR - GRID_START_HOUR }).map((_, i) => {
                  const hh = String(GRID_START_HOUR + i).padStart(2, "0");
                  return (
                    <Link
                      key={hh}
                      href={hrefForNewSlot(dateString, `${hh}:00`)}
                      aria-label={`${ar.calendar.emptySlot} ${s.name} ${hh}:00`}
                      className="absolute inset-x-0 hover:bg-primary-50/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                      style={{ top: i * ROW_HEIGHT, height: ROW_HEIGHT }}
                    />
                  );
                })}
                {laned.map((a) => (
                  <AppointmentBlock
                    key={a.id}
                    appt={a}
                    lane={a.lane}
                    laneCount={a.laneCount}
                    selected={selectedId === a.id}
                    href={hrefForAppointment(a.id)}
                  />
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
