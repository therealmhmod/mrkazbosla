import Link from "next/link";

import { Money, Num } from "@/components/domain/format";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import type { RevenueReport } from "@/db/queries/finance";
import type { DateRange } from "@/lib/dates";
import { ar } from "@/lib/i18n/ar";
import { cn } from "@/lib/utils";

export function FinanceRevenueTab({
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
  report: RevenueReport;
}) {
  const maxFinal = Math.max(1, ...report.bySpecialist.map((s) => s.final));
  return (
    <>
      <form method="get" className="flex flex-wrap items-center gap-3 mb-6">
        <input type="hidden" name="tab" value="revenue" />
        <div
          className="inline-flex rounded-lg bg-subtle p-1 border border-line"
          role="group"
          aria-label={ar.finance.tabs.revenue}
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
            <Input
              type="date"
              dir="ltr"
              name="from"
              defaultValue={fromParam ?? range.fromDate}
              aria-label={ar.calendar.date}
              className="h-10 w-40 text-start"
            />
            <span className="text-muted">–</span>
            <Input
              type="date"
              dir="ltr"
              name="to"
              defaultValue={toParam ?? range.toDate}
              aria-label={ar.calendar.date}
              className="h-10 w-40 text-start"
            />
            <input type="hidden" name="range" value="custom" />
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
                <span className="inline-flex items-center gap-1">
                  <span className="w-3 h-3 rounded bg-primary" />
                  {ar.finance.centerShare}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-3 h-3 rounded bg-accent" />
                  {ar.finance.specialistShare}
                </span>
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
                  <div
                    className="flex h-3 rounded-full overflow-hidden bg-subtle"
                    style={{ width: `${Math.max(4, (s.final / maxFinal) * 100)}%` }}
                  >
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
}
