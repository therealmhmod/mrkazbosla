import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";

import { AutoSubmitSelect } from "@/components/domain/auto-submit-select";
import { FollowupCard } from "@/components/domain/followup-card";
import { Num } from "@/components/domain/format";
import { Card, PageHead } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { getDb } from "@/db";
import { listSpecialists } from "@/db/queries/catalog";
import { countFollowupsForWeek, listFollowupsForWeek } from "@/db/queries/followups";
import { getAllSettings, SETTING_KEYS } from "@/db/queries/settings";
import {
  addDaysToDateString,
  cairoLocalToInstant,
  cairoWeekStartSaturday,
  formatDateCairo,
  parseIsoDate,
  parseSearchParamString,
  todayCairo,
} from "@/lib/dates";
import { ar } from "@/lib/i18n/ar";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

const STATUS_FILTERS = [
  { key: "", label: ar.followups.filters.all },
  { key: "pending", label: ar.followups.filters.pending },
  { key: "done", label: ar.followups.filters.done },
  { key: "noanswer", label: ar.followups.filters.noanswer },
  { key: "postponed", label: ar.followups.filters.postponed },
] as const;

export default async function FollowupsPage({
  searchParams,
}: {
  searchParams: Promise<{ week?: string | string[]; status?: string | string[]; specialistId?: string | string[] }>;
}) {
  const params = await searchParams;
  const anchor = parseIsoDate(params.week) ?? todayCairo();
  const weekStart = cairoWeekStartSaturday(cairoLocalToInstant(anchor, "12:00"));
  const weekEnd = addDaysToDateString(weekStart, 6);
  const rawStatus = parseSearchParamString(params.status);
  const status = rawStatus && STATUS_FILTERS.some((s) => s.key === rawStatus) ? rawStatus : "";
  const specialistId = parseSearchParamString(params.specialistId);

  const db = getDb();
  const [counts, rows, specialists, allSettings] = await Promise.all([
    countFollowupsForWeek(db, weekStart),
    listFollowupsForWeek(db, weekStart, {
      status: status || undefined,
      specialistId: specialistId || undefined,
    }),
    listSpecialists(db),
    getAllSettings(db),
  ]);

  const template = allSettings[SETTING_KEYS.whatsappTemplate] ?? "";
  const centerPhone = allSettings[SETTING_KEYS.centerPhone] ?? "";
  const pct = counts.total ? Math.round((counts.done / counts.total) * 100) : 0;

  function href(patch: Record<string, string | null>): string {
    const next = new URLSearchParams();
    next.set("week", weekStart);
    if (status) next.set("status", status);
    if (specialistId) next.set("specialistId", specialistId);
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === "") next.delete(k);
      else next.set(k, v);
    }
    return `/followups?${next.toString()}`;
  }

  return (
    <>
      <PageHead
        title={ar.followups.title}
        subtitle={`${ar.followups.weekRange} ${weekStart.split("-").reverse().join("/")} ${ar.followups.to} ${weekEnd.split("-").reverse().join("/")}`}
        actions={
          <div className="flex items-center gap-1">
            <Link
              href={href({ week: addDaysToDateString(weekStart, -7) })}
              aria-label={ar.followups.previousWeek}
              className="inline-flex w-10 h-10 items-center justify-center rounded-lg text-muted hover:bg-subtle"
            >
              <ChevronRight className="w-5 h-5" aria-hidden="true" />
            </Link>
            <Link
              href={href({ week: todayCairo() })}
              className="inline-flex items-center h-8 px-3 rounded-lg border border-line bg-card text-xs font-medium hover:bg-subtle"
            >
              {ar.calendar.today}
            </Link>
            <Link
              href={href({ week: addDaysToDateString(weekStart, 7) })}
              aria-label={ar.followups.nextWeek}
              className="inline-flex w-10 h-10 items-center justify-center rounded-lg text-muted hover:bg-subtle"
            >
              <ChevronLeft className="w-5 h-5" aria-hidden="true" />
            </Link>
          </div>
        }
      />

      <Card className="mb-4">
        <div className="p-5 flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="flex-1">
            <p className="text-lg font-semibold text-ink">
              {ar.followups.progress} <Num value={counts.done} /> {ar.followups.of} <Num value={counts.total} />
            </p>
            <div
              className="mt-3 h-3 rounded-full bg-subtle overflow-hidden border border-line"
              role="progressbar"
              aria-valuenow={counts.done}
              aria-valuemin={0}
              aria-valuemax={counts.total}
              aria-label={ar.followups.title}
            >
              <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
            </div>
          </div>
        </div>
      </Card>

      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="inline-flex rounded-lg bg-subtle p-1 border border-line" role="group" aria-label={ar.followups.title}>
          {STATUS_FILTERS.map((f) => (
            <Link
              key={f.key || "all"}
              href={href({ status: f.key || null })}
              aria-current={status === f.key ? "page" : undefined}
              className={cn(
                "inline-flex h-8 px-3 rounded-md text-sm font-medium items-center",
                status === f.key ? "bg-card text-ink shadow-sm" : "text-muted hover:text-ink",
              )}
            >
              {f.label}
            </Link>
          ))}
        </div>
        <form method="get" className="w-48">
          <input type="hidden" name="week" value={weekStart} />
          {status ? <input type="hidden" name="status" value={status} /> : null}
          <AutoSubmitSelect name="specialistId" defaultValue={specialistId} aria-label={ar.followups.allSpecialists}>
            <option value="">{ar.followups.allSpecialists}</option>
            {specialists
              .filter((s) => s.active)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
          </AutoSubmitSelect>
        </form>
      </div>

      {rows.length === 0 ? (
        <Card>
          <EmptyState
            title={counts.total === 0 ? ar.followups.noFollowupsWeek : ar.followups.emptyTitle}
            text={counts.total === 0 ? ar.followups.noFollowupsWeek : ar.followups.emptyText}
            action={
              status ? (
                <Link href={href({ status: null })} className="inline-flex items-center h-10 px-4 rounded-lg bg-primary-gradient text-white text-sm font-medium">
                  {ar.followups.showAll}
                </Link>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
          {rows.map((row) => (
            <FollowupCard
              key={row.followup.id}
              template={template}
              centerPhone={centerPhone}
              item={{
                id: row.followup.id,
                clientId: row.followup.clientId,
                clientName: row.clientName,
                clientPhone: row.clientPhone,
                caseSummary: row.caseSummary,
                specialistName: row.specialistName,
                lastSessionDateLabel: row.lastSessionAt ? formatDateCairo(row.lastSessionAt) : "—",
                status: row.followup.status,
                note: row.followup.note,
                dueDateLabel: row.followup.dueDate.split("-").reverse().join("/"),
              }}
            />
          ))}
        </div>
      )}
    </>
  );
}
