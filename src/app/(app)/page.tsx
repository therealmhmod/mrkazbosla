import { CalendarCheck, CircleAlert, PhoneCall, Wallet } from "lucide-react";
import Link from "next/link";

import { Avatar } from "@/components/domain/avatar";
import { Money, Num, Phone } from "@/components/domain/format";
import { TodayActions } from "@/components/domain/today-actions";
import { StatusChip } from "@/components/ui/badge";
import { Card, CardHead, PageHead } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { getDb } from "@/db";
import {
  getLowBalanceClients,
  getOngoingLinkSpecialistNames,
  getTodayAppointments,
} from "@/db/queries/dashboard";
import { getClientsByBalance, getDailyCash } from "@/db/queries/finance";
import { countFollowupsForWeek } from "@/db/queries/followups";
import {
  addDaysToDateString,
  cairoLocalToInstant,
  cairoWeekStartSaturday,
  formatArabicDateLong,
  formatDateCairo,
  formatTimeCairo,
  todayCairo,
} from "@/lib/dates";
import { ar } from "@/lib/i18n/ar";
import { cn } from "@/lib/utils";
import { requireStaffOrRedirect } from "@/lib/require-staff";

export const dynamic = "force-dynamic";

function StatCard({
  title,
  icon,
  children,
  foot,
  tone = "primary",
}: {
  title: string;
  icon: React.ReactNode;
  children: React.ReactNode;
  foot: React.ReactNode;
  tone?: "primary" | "accent" | "red";
}) {
  return (
    <Card>
      <div className="p-5 flex flex-col gap-3 h-full">
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium text-muted">{title}</p>
          <span
            className={cn(
              "inline-flex w-9 h-9 items-center justify-center rounded-lg",
              tone === "accent" && "bg-accent-50 text-accent-700",
              tone === "red" && "bg-red-50 text-red-700",
              tone === "primary" && "bg-primary-50 text-primary-700",
            )}
          >
            {icon}
          </span>
        </div>
        {children}
        <div className="text-xs text-muted">{foot}</div>
      </div>
    </Card>
  );
}

export default async function DashboardPage() {
  const user = await requireStaffOrRedirect();
  const db = getDb();
  const today = todayCairo();
  const dayFrom = cairoLocalToInstant(today, "00:00");
  const dayTo = cairoLocalToInstant(addDaysToDateString(today, 1), "00:00");
  const weekStart = cairoWeekStartSaturday(cairoLocalToInstant(today, "12:00"));

  const [todayAppts, cash, followCounts, owing, lowBalance] = await Promise.all([
    getTodayAppointments(db, dayFrom, dayTo),
    getDailyCash(db, dayFrom, dayTo),
    countFollowupsForWeek(db, weekStart),
    getClientsByBalance(db, true),
    getLowBalanceClients(db, 22000, 5),
  ]);

  const pendingFollowups = followCounts.total - followCounts.done;
  const attendedCount = todayAppts.filter((a) => a.appointment.status === "attended").length;
  const scheduledCount = todayAppts.filter((a) => a.appointment.status === "scheduled").length;
  const noShowCount = todayAppts.filter((a) => a.appointment.status === "no_show").length;
  const cancelledCount = todayAppts.filter((a) => a.appointment.status === "cancelled").length;
  const totalDebt = owing.reduce((sum, c) => sum + Math.abs(c.balance), 0);
  const methodLabel = (m: string) =>
    ar.billing.methods[m as keyof typeof ar.billing.methods] ?? m;
  const firstName = (user.name ?? user.email).split(" ")[0];

  return (
    <>
      <PageHead
        title={`${ar.dashboard.welcome}، ${firstName}`}
        subtitle={formatArabicDateLong(new Date())}
        actions={
          <>
            <Link href="/clients/new" className={cn(buttonVariants({ variant: "outline" }))}>
              {ar.shell.newClient}
            </Link>
            <Link href="/calendar?new=1" className={cn(buttonVariants({ variant: "outline" }))}>
              {ar.shell.newAppointment}
            </Link>
            <Link href="/finance" className={cn(buttonVariants({ variant: "primary" }))}>
              {ar.shell.newPayment}
            </Link>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 mb-6">
        <StatCard
          title={ar.dashboard.todayAppointments}
          icon={<CalendarCheck className="w-5 h-5" aria-hidden="true" />}
          foot={
            <div className="flex flex-wrap gap-x-3 gap-y-1">
              <span className="text-green-700"><Num value={attendedCount} /> {ar.statusLabels.attended}</span>
              <span className="text-blue-700"><Num value={scheduledCount} /> {ar.statusLabels.scheduled}</span>
              <span className="text-red-700"><Num value={noShowCount} /> {ar.statusLabels.no_show}</span>
              <span><Num value={cancelledCount} /> {ar.statusLabels.cancelled}</span>
            </div>
          }
        >
          <p className="text-3xl font-bold text-ink"><Num value={todayAppts.length} /></p>
        </StatCard>

        <StatCard
          title={ar.dashboard.pendingFollowups}
          icon={<PhoneCall className="w-5 h-5" aria-hidden="true" />}
          tone="accent"
          foot={
            <Link href="/followups" className="text-primary-700 font-medium hover:underline">
              {ar.dashboard.openFollowups}
            </Link>
          }
        >
          <p className="text-3xl font-bold text-ink"><Num value={pendingFollowups} /></p>
        </StatCard>

        <StatCard
          title={ar.dashboard.todayCash}
          icon={<Wallet className="w-5 h-5" aria-hidden="true" />}
          foot={
            <ul className="flex flex-col gap-1">
              {cash.byMethod.map((m) => (
                <li key={m.method} className="flex justify-between">
                  <span>{methodLabel(m.method)}</span>
                  <Money piasters={m.amount} className="text-ink" />
                </li>
              ))}
            </ul>
          }
        >
          <p className="text-3xl font-bold text-ink"><Money piasters={cash.total} /></p>
        </StatCard>

        <StatCard
          title={ar.dashboard.clientsOwing}
          icon={<CircleAlert className="w-5 h-5" aria-hidden="true" />}
          tone="red"
          foot={
            <>
              {ar.dashboard.totalDebts}{" "}
              <span className="text-red-700 font-semibold"><Money piasters={-totalDebt} /></span>
            </>
          }
        >
          <p className="text-3xl font-bold text-ink"><Num value={owing.length} /></p>
        </StatCard>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2 overflow-hidden">
          <CardHead
            title={ar.dashboard.todayAppointments}
            actions={
              <Link href={`/calendar?view=day&date=${today}`} className="inline-flex items-center gap-1 text-sm text-primary-700 font-medium hover:underline">
                {ar.dashboard.viewDayInCalendar}
              </Link>
            }
          />
          {todayAppts.length === 0 ? (
            <EmptyState title={ar.dashboard.todayAppointments} text={ar.common.emptyGeneric} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-start text-xs font-medium text-muted border-b border-line bg-subtle/60">
                    <th scope="col" className="px-4 py-3 font-medium text-start">{ar.calendar.time}</th>
                    <th scope="col" className="px-4 py-3 font-medium text-start">{ar.calendar.client}</th>
                    <th scope="col" className="px-4 py-3 font-medium text-start">{ar.calendar.specialist}</th>
                    <th scope="col" className="px-4 py-3 font-medium text-start">{ar.calendar.service}</th>
                    <th scope="col" className="px-4 py-3 font-medium text-start">{ar.common.status}</th>
                    <th scope="col" className="px-4 py-3 font-medium"><span className="sr-only">{ar.common.actions}</span></th>
                  </tr>
                </thead>
                <tbody>
                  {todayAppts.map((row) => (
                    <tr key={row.appointment.id} className={cn("border-b border-line last:border-0 hover:bg-subtle/60", row.appointment.status === "cancelled" && "text-muted")}>
                      <td className="px-4 py-3 align-middle font-semibold"><span dir="ltr">{formatTimeCairo(row.appointment.startsAt)}</span></td>
                      <td className="px-4 py-3 align-middle">
                        <Link href={`/clients/${row.appointment.clientId}`} className="font-medium text-ink hover:text-primary-700">
                          {row.clientName}
                        </Link>
                      </td>
                      <td className="px-4 py-3 align-middle text-muted">{row.specialistName}</td>
                      <td className="px-4 py-3 align-middle text-muted whitespace-nowrap">{row.serviceName}</td>
                      <td className="px-4 py-3 align-middle">
                        <StatusChip
                          statusKey={row.appointment.status}
                          label={ar.statusLabels[row.appointment.status as keyof typeof ar.statusLabels] ?? row.appointment.status}
                        />
                      </td>
                      <td className="px-4 py-3 align-middle">
                        {row.appointment.status === "scheduled" ? (
                          <TodayActions
                            appointmentId={row.appointment.id}
                            priceDecimal={row.servicePrice}
                            defaultDiscountDecimal={row.clientDefaultDiscount}
                            specialistShareDecimal={row.specialistShare}
                            balancePiasters={row.balance}
                            isAssessmentService={row.serviceIsAssessment}
                            serviceName={row.serviceName}
                          />
                        ) : (
                          <span className="text-xs text-muted" dir="ltr">{formatDateCairo(row.appointment.startsAt)}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <div className="flex flex-col gap-6">
          <Card>
            <CardHead
              title={ar.dashboard.pendingFollowups}
              actions={
                <Link href="/followups" className="text-sm text-primary-700 font-medium hover:underline">
                  {ar.common.all}
                </Link>
              }
            />
            <FollowupStrip db={db} weekStart={weekStart} />
          </Card>

          <Card>
            <CardHead title={ar.dashboard.lowBalanceTitle} subtitle={ar.dashboard.lowBalanceHint} />
            {lowBalance.length === 0 && owing.length === 0 ? (
              <p className="px-5 pb-5 text-sm text-muted">{ar.common.emptyGeneric}</p>
            ) : (
              <ul className="px-2 pb-3">
                {[...owing.slice(0, 3), ...lowBalance].slice(0, 5).map((c) => (
                  <li key={c.clientId}>
                    <Link href={`/clients/${c.clientId}?tab=payments`} className="flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-subtle">
                      <Avatar name={c.fullName} />
                      <span className="flex-1 text-sm font-medium text-ink truncate">{c.fullName}</span>
                      <Money
                        piasters={c.balance}
                        className={cn("text-sm font-semibold", c.balance < 0 ? "text-red-700" : c.balance > 0 ? "text-green-700" : "text-muted")}
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}

async function FollowupStrip({ db, weekStart }: { db: import("@/db").Db; weekStart: string }) {
  const { listFollowupsForWeek } = await import("@/db/queries/followups");
  const rows = (await listFollowupsForWeek(db, weekStart, { status: "pending" })).slice(0, 5);
  if (!rows.length) {
    return <p className="px-5 pb-5 text-sm text-muted">{ar.common.emptyGeneric}</p>;
  }
  const names = await getOngoingLinkSpecialistNames(
    db,
    rows.map((r) => r.followup.clientId),
  );
  void names;
  return (
    <ul className="px-2 pb-3">
      {rows.map((r) => (
        <li key={r.followup.id} className="flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-subtle">
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-ink truncate">{r.clientName}</p>
            <p className="text-xs text-muted">
              {ar.followups.lastSession}{" "}
              {r.lastSessionAt ? <span dir="ltr">{formatDateCairo(r.lastSessionAt)}</span> : "—"}
              {r.specialistName ? <> · {r.specialistName}</> : null}
            </p>
          </div>
          <Phone value={r.clientPhone} className="text-xs text-muted" />
        </li>
      ))}
    </ul>
  );
}
