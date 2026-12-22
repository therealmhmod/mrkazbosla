import Link from "next/link";

import { Avatar } from "@/components/domain/avatar";
import { Money, Num, Phone } from "@/components/domain/format";
import { QuickPaymentDialog } from "@/components/domain/quick-payment-dialog";
import { Card, PageHead } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { getDb } from "@/db";
import { listSpecialists } from "@/db/queries/catalog";
import { listClients } from "@/db/queries/clients";
import {
  getAttendanceReport,
  getClientsByBalance,
  getDailyCash,
  getRevenueReport,
} from "@/db/queries/finance";
import { getAllSettings, SETTING_KEYS } from "@/db/queries/settings";
import {
  addDaysToDateString,
  cairoLocalToInstant,
  formatDateCairo,
  formatTimeCairo,
  parseIsoDate,
  parseSearchParamString,
  resolveRange,
  todayCairo,
} from "@/lib/dates";
import { ar } from "@/lib/i18n/ar";
import { formatMoney, parseToPiasters } from "@/lib/money";

function formatMoneyText(piasters: number): string {
  return formatMoney(piasters);
}
import { cn } from "@/lib/utils";
import { buildWhatsAppLink } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

const TABS = [
  { key: "today", label: ar.finance.tabs.today },
  { key: "revenue", label: ar.finance.tabs.revenue },
  { key: "attendance", label: ar.finance.tabs.attendance },
  { key: "debts", label: ar.finance.tabs.debts },
  { key: "credits", label: ar.finance.tabs.credits },
] as const;

type TabKey = (typeof TABS)[number]["key"];

export default async function FinancePage({
  searchParams,
}: {
  searchParams: Promise<{
    tab?: string | string[];
    date?: string | string[];
    range?: string | string[];
    from?: string | string[];
    to?: string | string[];
    newPayment?: string | string[];
  }>;
}) {
  const params = await searchParams;
  const tabParam = parseSearchParamString(params.tab);
  const tab: TabKey = TABS.some((t) => t.key === tabParam) ? (tabParam as TabKey) : "today";
  const openNewPayment = parseSearchParamString(params.newPayment) === "1";
  const db = getDb();
  const today = todayCairo();

  const [quickClientsRes, quickSpecialists] = await Promise.all([
    listClients(db, { pageSize: 30 }),
    listSpecialists(db),
  ]);
  const quickClients = quickClientsRes.rows.map((c) => ({
    id: c.id,
    fullName: c.fullName,
    phone: c.phone,
  }));
  const activeSpecialists = quickSpecialists
    .filter((s) => s.active)
    .map((s) => ({ id: s.id, name: s.name }));

  let content: React.ReactNode = null;

  if (tab === "today") {
    const date = parseIsoDate(params.date) ?? today;
    const from = cairoLocalToInstant(date, "00:00");
    const to = cairoLocalToInstant(addDaysToDateString(date, 1), "00:00");
    const cash = await getDailyCash(db, from, to);
    const methodLabel = (m: string) =>
      ar.billing.methods[m as keyof typeof ar.billing.methods] ?? m;
    content = (
      <>
        <form method="get" className="flex items-center gap-2 mb-6">
          <input type="hidden" name="tab" value="today" />
          <Input type="date" dir="ltr" name="date" defaultValue={date} aria-label={ar.calendar.date} className="h-10 w-44 text-start" />
          <button type="submit" className="inline-flex items-center h-10 px-4 rounded-lg bg-primary-gradient text-white text-sm font-medium shadow-sm">
            {ar.common.search}
          </button>
          <Link href="/finance?tab=today" className="inline-flex items-center h-10 px-3 rounded-lg border border-line bg-card text-sm hover:bg-subtle">
            {ar.calendar.today}
          </Link>
        </form>
        <div className="grid gap-4 md:grid-cols-4 mb-6">
          <Card className="border-0">
            <div className="p-5 bg-primary-gradient rounded-xl h-full text-white">
              <p className="text-sm opacity-90">{ar.finance.todayTotal}</p>
              <p className="text-3xl font-bold mt-2">
                <Money piasters={cash.total} />
              </p>
              <p className="text-xs opacity-80 mt-2">
                <Num value={cash.count} /> {ar.finance.operationsWord}
              </p>
            </div>
          </Card>
          {cash.byMethod.map((m) => (
            <Card key={m.method}>
              <div className="p-5">
                <p className="text-sm text-muted">{methodLabel(m.method)}</p>
                <p className="text-2xl font-bold text-ink mt-2">
                  <Money piasters={m.amount} />
                </p>
                <p className="text-xs text-muted mt-1">
                  <Num value={m.count} /> {ar.finance.operationsWord}
                </p>
              </div>
            </Card>
          ))}
        </div>
        <Card className="overflow-hidden">
          <div className="px-5 pt-5 pb-3">
            <h2 className="text-base font-semibold text-ink">{ar.finance.todayOperations}</h2>
            <p className="text-sm text-muted mt-0.5" dir="ltr">{date.split("-").reverse().join("/")}</p>
          </div>
          {cash.payments.length === 0 ? (
            <EmptyState title={ar.finance.todayOperations} text={ar.finance.emptyDay} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-start text-xs font-medium text-muted border-b border-line bg-subtle/60">
                    <th scope="col" className="px-4 py-3 font-medium text-start">{ar.finance.colTime}</th>
                    <th scope="col" className="px-4 py-3 font-medium text-start">{ar.finance.colClient}</th>
                    <th scope="col" className="px-4 py-3 font-medium text-start">{ar.finance.colType}</th>
                    <th scope="col" className="px-4 py-3 font-medium text-start">{ar.finance.colMethod}</th>
                    <th scope="col" className="px-4 py-3 font-medium text-start">{ar.finance.colAmount}</th>
                  </tr>
                </thead>
                <tbody>
                  {cash.payments.map((r) => (
                    <tr key={r.payment.id} className="border-b border-line last:border-0">
                      <td className="px-4 py-3 align-middle"><span dir="ltr">{formatTimeCairo(r.payment.paidAt)}</span></td>
                      <td className="px-4 py-3 align-middle font-medium text-ink">{r.clientName}</td>
                      <td className="px-4 py-3 align-middle">{ar.billing.kinds[r.payment.kind as keyof typeof ar.billing.kinds]}</td>
                      <td className="px-4 py-3 align-middle text-muted">{methodLabel(r.payment.method)}</td>
                      <td className="px-4 py-3 align-middle font-semibold">
                        <Money piasters={parseToPiasters(r.payment.amount)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </>
    );
  } else if (tab === "revenue") {
    const preset = parseSearchParamString(params.range) || "month";
    const fromParam = parseIsoDate(params.from) ?? undefined;
    const toParam = parseIsoDate(params.to) ?? undefined;
    const range = resolveRange(preset, fromParam, toParam, today);
    const report = await getRevenueReport(db, range.fromInstant, range.toExclusive);
    const maxFinal = Math.max(1, ...report.bySpecialist.map((s) => s.final));
    content = (
      <>
        <form method="get" className="flex flex-wrap items-center gap-3 mb-6">
          <input type="hidden" name="tab" value="revenue" />
          <div className="inline-flex rounded-lg bg-subtle p-1 border border-line" role="group" aria-label={ar.finance.tabs.revenue}>
            {(
              [
                ["week", ar.finance.rangeWeek],
                ["month", ar.finance.rangeMonth],
                ["custom", ar.finance.rangeCustom],
              ] as const
            ).map(([key, label]) => (
              <Link
                key={key}
                href={`/finance?tab=revenue&range=${key}`}
                aria-current={preset === key ? "page" : undefined}
                className={cn(
                  "inline-flex h-8 px-3 rounded-md text-sm font-medium items-center",
                  preset === key ? "bg-card text-ink shadow-sm" : "text-muted hover:text-ink",
                )}
              >
                {label}
              </Link>
            ))}
          </div>
          {preset === "custom" ? (
            <div className="flex items-center gap-2">
              <Input type="date" dir="ltr" name="from" defaultValue={fromParam ?? range.fromDate} aria-label={ar.calendar.date} className="h-10 w-40 text-start" />
              <span className="text-muted">–</span>
              <Input type="date" dir="ltr" name="to" defaultValue={toParam ?? range.toDate} aria-label={ar.calendar.date} className="h-10 w-40 text-start" />
              <input type="hidden" name="range" value="custom" />
              <button type="submit" className="inline-flex items-center h-10 px-4 rounded-lg bg-primary-gradient text-white text-sm font-medium shadow-sm">
                {ar.common.search}
              </button>
            </div>
          ) : (
            <span className="text-sm text-muted" dir="ltr">
              {range.fromDate.split("-").reverse().join("/")} – {range.toDate.split("-").reverse().join("/")}
            </span>
          )}
        </form>

        <div className="grid gap-4 sm:grid-cols-3 mb-6">
          {[
            [ar.finance.totalRevenue, report.totalFinal],
            [ar.finance.centerShare, report.totalCenter],
            [ar.finance.specialistShare, report.totalSpecialist],
          ].map(([label, value]) => (
            <Card key={label as string}>
              <div className="p-5">
                <p className="text-sm text-muted">{label}</p>
                <p className="text-2xl font-bold text-ink mt-1">
                  <Money piasters={value as number} />
                </p>
              </div>
            </Card>
          ))}
        </div>

        {report.bySpecialist.length === 0 ? (
          <Card>
            <EmptyState title={ar.finance.tabs.revenue} text={ar.finance.emptyRevenue} />
          </Card>
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <div className="px-5 pt-5 pb-3 flex items-center justify-between">
                <h2 className="text-base font-semibold text-ink">{ar.finance.bySpecialist}</h2>
                <div className="flex gap-3 text-xs text-muted">
                  <span className="inline-flex items-center gap-1"><span className="w-3 h-3 rounded bg-primary" />{ar.finance.centerShare}</span>
                  <span className="inline-flex items-center gap-1"><span className="w-3 h-3 rounded bg-accent" />{ar.finance.specialistShare}</span>
                </div>
              </div>
              <div className="px-5 pb-5 flex flex-col gap-4">
                {report.bySpecialist.map((s) => (
                  <div key={s.specialistId}>
                    <div className="flex justify-between text-sm mb-1.5">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full" style={{ background: s.color }} aria-hidden="true" />
                        {s.name}
                      </span>
                      <Money piasters={s.final} className="font-semibold" />
                    </div>
                    <div className="flex h-3 rounded-full overflow-hidden bg-subtle" style={{ width: `${Math.max(4, (s.final / maxFinal) * 100)}%` }}>
                      <div className="bg-primary" style={{ width: s.final ? `${(s.center / s.final) * 100}%` : "0%" }} />
                      <div className="bg-accent flex-1" />
                    </div>
                  </div>
                ))}
              </div>
            </Card>
            <Card className="overflow-hidden">
              <div className="px-5 pt-5 pb-3">
                <h2 className="text-base font-semibold text-ink">{ar.finance.byService}</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-start text-xs font-medium text-muted border-b border-line bg-subtle/60">
                      <th scope="col" className="px-4 py-3 font-medium text-start">{ar.finance.colService}</th>
                      <th scope="col" className="px-4 py-3 font-medium text-start">{ar.finance.colSessions}</th>
                      <th scope="col" className="px-4 py-3 font-medium text-start">{ar.finance.colRevenue}</th>
                      <th scope="col" className="px-4 py-3 font-medium text-start">{ar.finance.colCenter}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.byService.map((s) => (
                      <tr key={s.serviceId} className="border-b border-line last:border-0">
                        <td className="px-4 py-3 align-middle font-medium">{s.name}</td>
                        <td className="px-4 py-3 align-middle"><Num value={s.count} /></td>
                        <td className="px-4 py-3 align-middle font-semibold"><Money piasters={s.final} /></td>
                        <td className="px-4 py-3 align-middle"><Money piasters={s.center} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        )}
      </>
    );
  } else if (tab === "attendance") {
    const preset = parseSearchParamString(params.range) || "month";
    const fromParam = parseIsoDate(params.from) ?? undefined;
    const toParam = parseIsoDate(params.to) ?? undefined;
    const range = resolveRange(preset, fromParam, toParam, today);
    const report = await getAttendanceReport(db, range.fromInstant, range.toExclusive);
    content = (
      <>
        <form method="get" className="flex flex-wrap items-center gap-3 mb-6">
          <input type="hidden" name="tab" value="attendance" />
          <div className="inline-flex rounded-lg bg-subtle p-1 border border-line" role="group" aria-label={ar.finance.tabs.attendance}>
            {(
              [
                ["week", ar.finance.rangeWeek],
                ["month", ar.finance.rangeMonth],
                ["custom", ar.finance.rangeCustom],
              ] as const
            ).map(([key, label]) => (
              <Link
                key={key}
                href={`/finance?tab=attendance&range=${key}`}
                aria-current={preset === key ? "page" : undefined}
                className={cn(
                  "inline-flex h-8 px-3 rounded-md text-sm font-medium items-center",
                  preset === key ? "bg-card text-ink shadow-sm" : "text-muted hover:text-ink",
                )}
              >
                {label}
              </Link>
            ))}
          </div>
          {preset === "custom" ? (
            <div className="flex items-center gap-2">
              <input type="hidden" name="range" value="custom" />
              <Input type="date" dir="ltr" name="from" defaultValue={fromParam ?? range.fromDate} aria-label={ar.timeline.dateFrom} className="h-10 w-40 text-start" />
              <span className="text-muted">–</span>
              <Input type="date" dir="ltr" name="to" defaultValue={toParam ?? range.toDate} aria-label={ar.timeline.dateTo} className="h-10 w-40 text-start" />
              <button type="submit" className="inline-flex items-center h-10 px-4 rounded-lg bg-primary-gradient text-white text-sm font-medium shadow-sm">
                {ar.common.search}
              </button>
            </div>
          ) : (
            <span className="text-sm text-muted" dir="ltr">
              {range.fromDate.split("-").reverse().join("/")} – {range.toDate.split("-").reverse().join("/")}
            </span>
          )}
        </form>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-6">
          <Card>
            <div className="p-5">
              <p className="text-sm text-muted">{ar.finance.attendance.attended}</p>
              <p className="text-2xl font-bold text-green-700 mt-1"><Num value={report.totals.attended} /></p>
            </div>
          </Card>
          <Card>
            <div className="p-5">
              <p className="text-sm text-muted">{ar.finance.attendance.noShow}</p>
              <p className="text-2xl font-bold text-red-700 mt-1"><Num value={report.totals.noShow} /></p>
            </div>
          </Card>
          <Card>
            <div className="p-5">
              <p className="text-sm text-muted">{ar.finance.attendance.cancelled}</p>
              <p className="text-2xl font-bold text-muted mt-1"><Num value={report.totals.cancelled} /></p>
            </div>
          </Card>
          <Card>
            <div className="p-5">
              <p className="text-sm text-muted">{ar.finance.attendance.rate}</p>
              <p className="text-2xl font-bold text-ink mt-1"><span dir="ltr">{report.totals.attendanceRate}%</span></p>
            </div>
          </Card>
        </div>

        {report.totals.total === 0 ? (
          <Card>
            <EmptyState title={ar.finance.tabs.attendance} text={ar.finance.attendance.empty} />
          </Card>
        ) : (
          <div className="flex flex-col gap-6">
            <div className="grid gap-6 lg:grid-cols-2">
              <Card className="overflow-hidden">
                <div className="px-5 pt-5 pb-3">
                  <h2 className="text-base font-semibold text-ink">{ar.finance.attendance.bySpecialist}</h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-start text-xs font-medium text-muted border-b border-line bg-subtle/60">
                        <th scope="col" className="px-4 py-3 font-medium text-start">{ar.calendar.specialist}</th>
                        <th scope="col" className="px-4 py-3 font-medium text-start">{ar.finance.attendance.attended}</th>
                        <th scope="col" className="px-4 py-3 font-medium text-start">{ar.finance.attendance.noShow}</th>
                        <th scope="col" className="px-4 py-3 font-medium text-start">{ar.finance.attendance.cancelled}</th>
                        <th scope="col" className="px-4 py-3 font-medium text-start">{ar.finance.attendance.rate}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.bySpecialist.map((s) => (
                        <tr key={s.specialistId} className="border-b border-line last:border-0">
                          <td className="px-4 py-3 align-middle font-medium">
                            <span className="inline-flex items-center gap-1.5">
                              <span className="w-2 h-2 rounded-full" style={{ background: s.color }} aria-hidden="true" />
                              {s.name}
                            </span>
                          </td>
                          <td className="px-4 py-3 align-middle text-green-700 font-semibold"><Num value={s.attended} /></td>
                          <td className="px-4 py-3 align-middle text-red-700"><Num value={s.noShow} /></td>
                          <td className="px-4 py-3 align-middle text-muted"><Num value={s.cancelled} /></td>
                          <td className="px-4 py-3 align-middle font-medium"><span dir="ltr">{s.attendanceRate}%</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>

              <Card className="overflow-hidden">
                <div className="px-5 pt-5 pb-3">
                  <h2 className="text-base font-semibold text-ink">{ar.finance.attendance.byDay}</h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-start text-xs font-medium text-muted border-b border-line bg-subtle/60">
                        <th scope="col" className="px-4 py-3 font-medium text-start">{ar.calendar.date}</th>
                        <th scope="col" className="px-4 py-3 font-medium text-start">{ar.finance.attendance.attended}</th>
                        <th scope="col" className="px-4 py-3 font-medium text-start">{ar.finance.attendance.noShow}</th>
                        <th scope="col" className="px-4 py-3 font-medium text-start">{ar.finance.attendance.cancelled}</th>
                        <th scope="col" className="px-4 py-3 font-medium text-start">{ar.finance.attendance.rate}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.byDay.map((d) => (
                        <tr key={d.day} className="border-b border-line last:border-0">
                          <td className="px-4 py-3 align-middle font-medium"><span dir="ltr">{d.day.split("-").reverse().join("/")}</span></td>
                          <td className="px-4 py-3 align-middle text-green-700 font-semibold"><Num value={d.attended} /></td>
                          <td className="px-4 py-3 align-middle text-red-700"><Num value={d.noShow} /></td>
                          <td className="px-4 py-3 align-middle text-muted"><Num value={d.cancelled} /></td>
                          <td className="px-4 py-3 align-middle font-medium"><span dir="ltr">{d.attendanceRate}%</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>

            <Card className="overflow-hidden">
              <div className="px-5 pt-5 pb-3">
                <h2 className="text-base font-semibold text-ink">{ar.finance.attendance.byClient}</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-start text-xs font-medium text-muted border-b border-line bg-subtle/60">
                      <th scope="col" className="px-4 py-3 font-medium text-start">{ar.finance.colClient}</th>
                      <th scope="col" className="px-4 py-3 font-medium text-start">{ar.finance.attendance.attended}</th>
                      <th scope="col" className="px-4 py-3 font-medium text-start">{ar.finance.attendance.noShow}</th>
                      <th scope="col" className="px-4 py-3 font-medium text-start">{ar.finance.attendance.cancelled}</th>
                      <th scope="col" className="px-4 py-3 font-medium text-start">{ar.finance.attendance.rate}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.byClient.map((c) => (
                      <tr key={c.clientId} className="border-b border-line last:border-0 hover:bg-subtle/60">
                        <td className="px-4 py-3 align-middle font-medium">
                          <Link href={`/clients/${c.clientId}`} className="text-ink hover:text-primary-700">{c.fullName}</Link>
                        </td>
                        <td className="px-4 py-3 align-middle text-green-700 font-semibold"><Num value={c.attended} /></td>
                        <td className="px-4 py-3 align-middle text-red-700"><Num value={c.noShow} /></td>
                        <td className="px-4 py-3 align-middle text-muted"><Num value={c.cancelled} /></td>
                        <td className="px-4 py-3 align-middle font-medium"><span dir="ltr">{c.attendanceRate}%</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        )}
      </>
    );
  } else {
    const owing = tab === "debts";
    const [rows, allSettings] = await Promise.all([
      getClientsByBalance(db, owing),
      getAllSettings(db),
    ]);
    const total = rows.reduce((sum, r) => sum + Math.abs(r.balance), 0);
    content = (
      <>
        <Card className="mb-6">
          <div className="p-5 flex items-center justify-between">
            <div>
              <p className="text-sm text-muted">{owing ? ar.finance.totalDebts : ar.finance.totalCredits}</p>
              <p className={cn("text-2xl font-bold mt-1", owing ? "text-red-700" : "text-green-700")}>
                <Money piasters={owing ? -total : total} />
              </p>
            </div>
            <p className="text-sm text-muted">
              <Num value={rows.length} /> {ar.finance.clientsWord}
            </p>
          </div>
        </Card>
        <Card className="overflow-hidden">
          {rows.length === 0 ? (
            <EmptyState title={owing ? ar.finance.tabs.debts : ar.finance.tabs.credits} text={owing ? ar.finance.emptyDebts : ar.finance.emptyCredits} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-start text-xs font-medium text-muted border-b border-line bg-subtle/60">
                    <th scope="col" className="px-4 py-3 font-medium text-start">{ar.finance.colClient}</th>
                    <th scope="col" className="px-4 py-3 font-medium text-start">{ar.clients.phoneColumn}</th>
                    <th scope="col" className="px-4 py-3 font-medium text-start">{ar.finance.colLastSpecialist}</th>
                    <th scope="col" className="px-4 py-3 font-medium text-start">{ar.finance.colLastVisit}</th>
                    <th scope="col" className="px-4 py-3 font-medium text-start">{ar.finance.colBalance}</th>
                    <th scope="col" className="px-4 py-3 font-medium"><span className="sr-only">{ar.common.actions}</span></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const waHref = owing
                      ? buildWhatsAppLink(r.phone, ar.finance.remindTemplate.replace("{amount}", formatMoneyText(Math.abs(r.balance))), {
                          client_name: r.fullName.split(" ")[0] ?? r.fullName,
                          specialist_name: "",
                          last_session_date: "",
                          center_phone: allSettings[SETTING_KEYS.centerPhone] ?? "",
                        })
                      : null;
                    return (
                      <tr key={r.clientId} className="border-b border-line last:border-0 hover:bg-subtle/60">
                        <td className="px-4 py-3 align-middle">
                          <Link href={`/clients/${r.clientId}?tab=payments`} className="flex items-center gap-3 font-medium text-ink hover:text-primary-700">
                            <Avatar name={r.fullName} />
                            {r.fullName}
                          </Link>
                        </td>
                        <td className="px-4 py-3 align-middle text-muted"><Phone value={r.phone} /></td>
                        <td className="px-4 py-3 align-middle">{r.lastSpecialistName ?? "—"}</td>
                        <td className="px-4 py-3 align-middle text-muted">
                          {r.lastVisit ? <span dir="ltr">{formatDateCairo(r.lastVisit)}</span> : "—"}
                        </td>
                        <td className={cn("px-4 py-3 align-middle font-semibold", r.balance < 0 ? "text-red-700" : "text-green-700")}>
                          <Money piasters={r.balance} />
                        </td>
                        <td className="px-4 py-3 align-middle">
                          {waHref ? (
                            <a href={waHref} target="_blank" rel="noreferrer" className="inline-flex items-center h-9 px-3 rounded-lg border border-line bg-card text-sm font-medium hover:bg-subtle">
                              {ar.finance.remindWhatsApp}
                            </a>
                          ) : (
                            <Link href={`/clients/${r.clientId}?tab=payments`} className="inline-flex items-center h-9 px-3 rounded-lg border border-line bg-card text-sm font-medium hover:bg-subtle">
                              {ar.finance.statementLink}
                            </Link>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHead
        title={ar.finance.title}
        subtitle={formatDateCairo(new Date())}
        actions={
          <QuickPaymentDialog
            initialClients={quickClients}
            specialists={activeSpecialists}
            defaultOpen={openNewPayment}
          />
        }
      />
      <nav className="flex gap-1 border-b border-line overflow-x-auto mb-6" aria-label={ar.finance.title}>
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`/finance?tab=${t.key}`}
            aria-current={tab === t.key ? "page" : undefined}
            className={cn(
              "inline-flex items-center px-4 h-11 text-sm font-medium border-b-2 -mb-px whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
              tab === t.key ? "border-primary text-primary-700" : "border-transparent text-muted hover:text-ink",
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {content}
    </>
  );
}
