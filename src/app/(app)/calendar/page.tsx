import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import Link from "next/link";

import { AppointmentDrawer, type OfferedService } from "@/components/domain/appointment-drawer";
import { AppointmentPanel } from "@/components/domain/appointment-panel";
import { DayGrid, WeekGrid, type CalendarAppointment } from "@/components/domain/calendar-grid";
import { Card, PageHead } from "@/components/ui/card";
import { getDb } from "@/db";
import { getAppointmentWithNames, listAppointmentsInRange } from "@/db/queries/appointments";
import { listClients } from "@/db/queries/clients";
import { listSpecialists } from "@/db/queries/catalog";
import { clients as clientsTable, specialistServices, services } from "@/db";
import { getClientBalanceInfo } from "@/db/queries/billing";
import {
  addDaysToDateString,
  cairoDateString,
  cairoLocalToInstant,
  cairoWeekStartSaturday,
  formatDateCairo,
  parseIsoDate,
  parseSearchParamList,
  parseSearchParamString,
  todayCairo,
} from "@/lib/dates";
import { ar } from "@/lib/i18n/ar";
import { cn } from "@/lib/utils";
import { uuidSchema } from "@/lib/validators/core";
import { and, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

type SearchParams = {
  view?: string | string[];
  date?: string | string[];
  spec?: string | string[];
  appt?: string | string[];
  edit?: string | string[];
  reschedule?: string | string[];
  new?: string | string[];
  newDate?: string | string[];
  newTime?: string | string[];
  client?: string | string[];
};

function validDate(value: unknown): string {
  return parseIsoDate(value) ?? todayCairo();
}

function buildHref(base: URLSearchParams, patch: Record<string, string | null>): string {
  const next = new URLSearchParams(base);
  for (const [key, value] of Object.entries(patch)) {
    if (value === null || value === "") next.delete(key);
    else next.set(key, value);
  }
  const qs = next.toString();
  return qs ? `/calendar?${qs}` : "/calendar";
}

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const view = parseSearchParamString(params.view) === "day" ? "day" : "week";
  const anchor = validDate(params.date);
  const db = getDb();

  const specialists = (await listSpecialists(db)).filter((s) => s.active);
  const knownIds = new Set(specialists.map((s) => s.id));
  const specParamList = parseSearchParamList(params.spec);
  const selectedIds = specParamList.length
    ? specParamList.filter((id) => knownIds.has(id))
    : specialists.map((s) => s.id);
  const selectedSpecialists = specialists.filter((s) => selectedIds.includes(s.id));

  const baseParams = new URLSearchParams();
  baseParams.set("view", view);
  baseParams.set("date", anchor);
  if (specParamList.length) baseParams.set("spec", specParamList.join(","));

  const weekStart = cairoWeekStartSaturday(cairoLocalToInstant(anchor, "12:00"));
  const days: Array<{ dateString: string; label: string; dayNumber: string; isToday: boolean }> = [];
  if (view === "week") {
    // Saturday..Thursday columns (Friday is the center's day off).
    for (let i = 0; i < 6; i += 1) {
      const dateString = addDaysToDateString(weekStart, i);
      const dow = new Date(`${dateString}T12:00:00Z`).getUTCDay();
      days.push({
        dateString,
        label: ar.weekDays[dow] ?? "",
        dayNumber: dateString.slice(8, 10),
        isToday: dateString === todayCairo(),
      });
    }
  }

  const rangeFrom =
    view === "week"
      ? cairoLocalToInstant(weekStart, "00:00")
      : cairoLocalToInstant(anchor, "00:00");
  const rangeTo =
    view === "week"
      ? cairoLocalToInstant(addDaysToDateString(weekStart, 7), "00:00")
      : cairoLocalToInstant(addDaysToDateString(anchor, 1), "00:00");

  const rows = await listAppointmentsInRange(db, rangeFrom, rangeTo, selectedIds);
  const calendarAppts: CalendarAppointment[] = rows.map((r) => ({
    id: r.appointment.id,
    clientName: r.clientName,
    specialistId: r.appointment.specialistId,
    specialistName: r.specialistName,
    specialistColor: r.specialistColor,
    serviceName: r.serviceName,
    status: r.appointment.status,
    startsAt: r.appointment.startsAt,
    endsAt: r.appointment.endsAt,
  }));

  const rawAppt = parseSearchParamString(params.appt);
  const rawEdit = parseSearchParamString(params.edit);
  const rawReschedule = parseSearchParamString(params.reschedule);
  const rawNewTime = parseSearchParamString(params.newTime);
  const rawClient = parseSearchParamString(params.client);
  const apptId = rawAppt && uuidSchema.safeParse(rawAppt).success ? rawAppt : undefined;
  const editId = rawEdit && uuidSchema.safeParse(rawEdit).success ? rawEdit : undefined;
  const rescheduleId =
    rawReschedule && uuidSchema.safeParse(rawReschedule).success ? rawReschedule : undefined;
  const drawerApptId = editId ?? rescheduleId;

  // Drawer data is only needed when a drawer/panel is open.
  const needsDrawerData = Boolean(params.new || drawerApptId);
  const [{ rows: clientRows }, offeredRows, drawerAppt] = needsDrawerData
    ? await Promise.all([
        listClients(db, { pageSize: 100 }),
        db
          .select({
            specialistId: specialistServices.specialistId,
            serviceId: services.id,
            name: services.name,
            price: services.price,
            durationMinutes: services.durationMinutes,
            specialistShare: specialistServices.specialistShare,
          })
          .from(specialistServices)
          .innerJoin(services, eq(specialistServices.serviceId, services.id)),
        drawerApptId ? getAppointmentWithNames(db, drawerApptId) : Promise.resolve(null),
      ])
    : [{ rows: [] }, [], null];

  const offeredBySpecialist: Record<string, OfferedService[]> = {};
  for (const row of offeredRows) {
    const list = offeredBySpecialist[row.specialistId] ?? [];
    list.push({
      serviceId: row.serviceId,
      name: row.name,
      price: row.price,
      durationMinutes: row.durationMinutes,
      specialistShare: row.specialistShare,
    });
    offeredBySpecialist[row.specialistId] = list;
  }

  const panelAppt = apptId ? await getAppointmentWithNames(db, apptId) : null;
  const panelExtras = panelAppt
    ? await (async () => {
        const [clientRow, shareRow, balanceInfo] = await Promise.all([
          db
            .select({ defaultDiscount: clientsTable.defaultDiscount })
            .from(clientsTable)
            .where(eq(clientsTable.id, panelAppt.appointment.clientId))
            .limit(1),
          db
            .select({ share: specialistServices.specialistShare })
            .from(specialistServices)
            .where(
              and(
                eq(specialistServices.specialistId, panelAppt.appointment.specialistId),
                eq(specialistServices.serviceId, panelAppt.appointment.serviceId),
              ),
            )
            .limit(1),
          getClientBalanceInfo(db, panelAppt.appointment.clientId),
        ]);
        return {
          defaultDiscountDecimal: clientRow[0]?.defaultDiscount ?? "0",
          specialistShareDecimal: shareRow[0]?.share ?? "0",
          balancePiasters: balanceInfo.balance,
        };
      })()
    : null;

  const rangeLabel =
    view === "week"
      ? `${days[0]?.dayNumber ?? ""} – ${days[days.length - 1]?.dayNumber ?? ""} ${ar.weekDays[new Date(`${weekStart}T12:00:00Z`).getUTCDay()] ?? ""}`
      : `${ar.weekDays[new Date(`${anchor}T12:00:00Z`).getUTCDay()] ?? ""} ${anchor.slice(8, 10)}/${anchor.slice(5, 7)}`;

  const hrefForAppointment = (id: string) => buildHref(baseParams, { appt: id });
  const hrefForNewSlot = (date: string, time: string) =>
    buildHref(baseParams, { new: "1", newDate: date, newTime: time, appt: null });
  const closeHref = buildHref(baseParams, { appt: null, edit: null, reschedule: null, new: null });

  function toggleSpecialist(id: string): string {
    const next = selectedIds.includes(id)
      ? selectedIds.filter((x) => x !== id)
      : [...selectedIds, id];
    return buildHref(baseParams, { spec: next.join(",") || null });
  }

  const drawerInitial = drawerAppt
    ? {
        id: drawerAppt.appointment.id,
        clientId: drawerAppt.appointment.clientId,
        specialistId: drawerAppt.appointment.specialistId,
        serviceId: drawerAppt.appointment.serviceId,
        date: cairoDateString(drawerAppt.appointment.startsAt),
        time: formatTimeShort(drawerAppt.appointment.startsAt),
        durationMinutes: Math.round(
          (drawerAppt.appointment.endsAt.getTime() - drawerAppt.appointment.startsAt.getTime()) / 60000,
        ),
        notes: drawerAppt.appointment.notes,
      }
    : undefined;

  return (
    <>
      <PageHead
        title={ar.calendar.title}
        subtitle={ar.calendar.subtitle}
        actions={
          <Link
            href={hrefForNewSlot(anchor, "10:00")}
            className="inline-flex items-center gap-2 h-10 px-4 rounded-lg bg-primary-gradient text-sm font-medium shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            {ar.calendar.newAppointment}
          </Link>
        }
      />

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 p-4 border-b border-line">
          <div className="flex items-center gap-1">
            <Link href={buildHref(baseParams, { date: addDaysToDateString(anchor, view === "week" ? -7 : -1) })} aria-label={ar.calendar.previous} className="inline-flex w-10 h-10 items-center justify-center rounded-lg text-muted hover:bg-subtle">
              <ChevronRight className="w-5 h-5" aria-hidden="true" />
            </Link>
            <Link href={buildHref(baseParams, { date: todayCairo() })} className="inline-flex items-center h-8 px-3 rounded-lg border border-line bg-card text-xs font-medium hover:bg-subtle">
              {ar.calendar.today}
            </Link>
            <Link href={buildHref(baseParams, { date: addDaysToDateString(anchor, view === "week" ? 7 : 1) })} aria-label={ar.calendar.next} className="inline-flex w-10 h-10 items-center justify-center rounded-lg text-muted hover:bg-subtle">
              <ChevronLeft className="w-5 h-5" aria-hidden="true" />
            </Link>
          </div>
          <h2 className="text-lg font-semibold text-ink">{rangeLabel}</h2>
          <div className="flex-1" />
          <div className="inline-flex rounded-lg bg-subtle p-1 border border-line" role="group" aria-label={ar.calendar.title}>
            <Link
              href={buildHref(baseParams, { view: "week" })}
              aria-current={view === "week" ? "page" : undefined}
              className={cn("inline-flex h-8 px-3 rounded-md text-sm font-medium items-center", view === "week" ? "bg-card text-ink shadow-sm" : "text-muted hover:text-ink")}
            >
              {ar.calendar.weekView}
            </Link>
            <Link
              href={buildHref(baseParams, { view: "day" })}
              aria-current={view === "day" ? "page" : undefined}
              className={cn("inline-flex h-8 px-3 rounded-md text-sm font-medium items-center", view === "day" ? "bg-card text-ink shadow-sm" : "text-muted hover:text-ink")}
            >
              {ar.calendar.dayView}
            </Link>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 px-4 py-3 border-b border-line bg-subtle/50">
          <span className="text-sm text-muted">{ar.calendar.specialistsFilter}</span>
          {specialists.map((s) => {
            const on = selectedIds.includes(s.id);
            return (
              <Link
                key={s.id}
                href={toggleSpecialist(s.id)}
                aria-current={on ? "true" : undefined}
                className={cn(
                  "inline-flex items-center gap-2 h-9 px-3 rounded-full border text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
                  !on && "border-dashed text-muted",
                )}
                style={on ? { background: `${s.color}14`, borderColor: `${s.color}66`, color: s.color } : undefined}
              >
                <span className="w-2 h-2 rounded-full" style={{ background: on ? s.color : "#D6D3D1" }} aria-hidden="true" />
                {s.name}
              </Link>
            );
          })}
        </div>

        {view === "week" ? (
          <WeekGrid
            days={days}
            appointments={calendarAppts}
            selectedId={apptId}
            hrefForAppointment={hrefForAppointment}
            hrefForNewSlot={hrefForNewSlot}
          />
        ) : (
          <DayGrid
            dateString={anchor}
            specialists={selectedSpecialists.map((s) => ({ id: s.id, name: s.name, specialty: s.specialty, color: s.color }))}
            appointments={calendarAppts}
            selectedId={apptId}
            hrefForAppointment={hrefForAppointment}
            hrefForNewSlot={hrefForNewSlot}
          />
        )}
      </Card>

      {panelAppt ? (
        <AppointmentPanel
          appointment={{
            id: panelAppt.appointment.id,
            clientId: panelAppt.appointment.clientId,
            clientName: panelAppt.clientName,
            clientPhone: panelAppt.clientPhone,
            specialistName: panelAppt.specialistName,
            specialistColor: panelAppt.specialistColor,
            serviceName: panelAppt.serviceName,
            servicePrice: panelAppt.servicePrice,
            serviceIsAssessment: panelAppt.serviceIsAssessment,
            status: panelAppt.appointment.status,
            dateLabel: formatDateCairo(panelAppt.appointment.startsAt),
            timeLabel: formatTimeShort(panelAppt.appointment.startsAt),
            notes: panelAppt.appointment.notes,
          }}
          closeHref={closeHref}
          editHref={buildHref(baseParams, { edit: panelAppt.appointment.id })}
          rescheduleHref={buildHref(baseParams, { reschedule: panelAppt.appointment.id })}
          defaultDiscountDecimal={panelExtras?.defaultDiscountDecimal ?? "0"}
          specialistShareDecimal={panelExtras?.specialistShareDecimal ?? "0"}
          balancePiasters={panelExtras?.balancePiasters ?? 0}
        />
      ) : null}

      {params.new ? (
        <AppointmentDrawer
          mode="create"
          closeHref={closeHref}
          clients={clientRows.map((c) => ({ id: c.id, fullName: c.fullName, phone: c.phone, defaultDiscount: c.defaultDiscount }))}
          specialists={selectedSpecialists.map((s) => ({ id: s.id, name: s.name, specialty: s.specialty, color: s.color }))}
          offeredBySpecialist={offeredBySpecialist}
          defaultDate={validDate(params.newDate)}
          defaultTime={rawNewTime && /^\d{2}:\d{2}$/.test(rawNewTime) ? rawNewTime : "10:00"}
          defaultClientId={
            rawClient && clientRows.some((c) => c.id === rawClient) ? rawClient : undefined
          }
        />
      ) : null}

      {drawerAppt && editId ? (
        <AppointmentDrawer
          mode="edit"
          closeHref={closeHref}
          clients={[]}
          specialists={[]}
          offeredBySpecialist={{}}
          initial={drawerInitial}
        />
      ) : null}

      {drawerAppt && rescheduleId ? (
        <AppointmentDrawer
          mode="reschedule"
          closeHref={closeHref}
          clients={[]}
          specialists={[]}
          offeredBySpecialist={{}}
          initial={drawerInitial}
        />
      ) : null}
    </>
  );
}

function formatTimeShort(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Cairo",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
  return parts;
}
