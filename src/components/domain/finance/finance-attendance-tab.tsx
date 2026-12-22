import Link from "next/link";

import { Num } from "@/components/domain/format";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import type { AttendanceReport } from "@/db/queries/finance";
import type { DateRange } from "@/lib/dates";
import { ar } from "@/lib/i18n/ar";
import { cn } from "@/lib/utils";

export function FinanceAttendanceTab({
  preset,
  fromParam,
  toParam,
  range,
  report,
}: {
  preset: string;
  fromParam?: string;
  toParam?: string;
  range: DateRange;
  report: AttendanceReport;
}) {
  return (
    <>
      <form method="get" className="flex flex-wrap items-center gap-3 mb-6">
        <input type="hidden" name="tab" value="attendance" />
        <div
          className="inline-flex rounded-lg bg-subtle p-1 border border-line"
          role="group"
          aria-label={ar.finance.tabs.attendance}
        >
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
            <Input
              type="date"
              dir="ltr"
              name="from"
              defaultValue={fromParam ?? range.fromDate}
              aria-label={ar.timeline.dateFrom}
              className="h-10 w-40 text-start"
            />
            <span className="text-muted">–</span>
            <Input
              type="date"
              dir="ltr"
              name="to"
              defaultValue={toParam ?? range.toDate}
              aria-label={ar.timeline.dateTo}
              className="h-10 w-40 text-start"
            />
            <button
              type="submit"
              className="inline-flex items-center h-10 px-4 rounded-lg bg-primary-gradient text-white text-sm font-medium shadow-sm"
            >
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
}
