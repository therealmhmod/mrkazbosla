import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";

import { Num } from "@/components/domain/format";
import { Card, PageHead } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Select } from "@/components/ui/input";
import { getDb } from "@/db";
import { listAuditLog, listDistinctAuditActions } from "@/db/queries/audit";
import {
  formatDateCairo,
  formatTimeCairo,
  parseOptionalDateRange,
  parseSearchParamString,
} from "@/lib/dates";
import { ar } from "@/lib/i18n/ar";

export const dynamic = "force-dynamic";

const ENTITIES = ["client", "specialist", "service", "appointment", "session", "payment", "followup", "assessment_report", "specialist_payout", "settings"] as const;

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{
    action?: string | string[];
    entity?: string | string[];
    from?: string | string[];
    to?: string | string[];
    page?: string | string[];
  }>;
}) {
  const params = await searchParams;
  const action = parseSearchParamString(params.action);
  const entity = parseSearchParamString(params.entity);
  const range = parseOptionalDateRange(params.from, params.to);
  const pageNum = Math.max(1, Number(parseSearchParamString(params.page) || "1") || 1);
  const db = getDb();
  const [{ rows, total }, actions] = await Promise.all([
    range.invalidRange
      ? Promise.resolve({ rows: [], total: 0 })
      : listAuditLog(db, {
          action: action || undefined,
          entity: entity || undefined,
          fromUtc: range.fromUtc,
          toUtc: range.toUtc,
          page: pageNum,
          pageSize: 50,
        }),
    listDistinctAuditActions(db),
  ]);
  const totalPages = Math.max(1, Math.ceil(total / 50));

  function href(p: number): string {
    const next = new URLSearchParams();
    if (action) next.set("action", action);
    if (entity) next.set("entity", entity);
    if (range.from) next.set("from", range.from);
    if (range.to) next.set("to", range.to);
    next.set("page", String(p));
    return `/audit?${next.toString()}`;
  }

  return (
    <>
      <PageHead title={ar.audit.title} subtitle={ar.audit.subtitle} />

      <Card className="overflow-hidden">
        <form method="get" className="flex flex-wrap items-center gap-3 p-4 border-b border-line">
          <div className="w-56">
            <Select name="action" defaultValue={action} aria-label={ar.audit.filterAction}>
              <option value="">{ar.audit.allActions}</option>
              {actions.map((a) => (
                <option key={a} value={a}>
                  {ar.audit.actionLabels[a] ?? a}
                </option>
              ))}
            </Select>
          </div>
          <div className="w-44">
            <Select name="entity" defaultValue={entity} aria-label={ar.audit.filterEntity}>
              <option value="">{ar.audit.allEntities}</option>
              {ENTITIES.map((e) => (
                <option key={e} value={e}>
                  {e}
                </option>
              ))}
            </Select>
          </div>
          <Input type="date" dir="ltr" name="from" defaultValue={range.from ?? ""} aria-label={ar.timeline.dateFrom} className="h-11 w-40 text-start" />
          <Input type="date" dir="ltr" name="to" defaultValue={range.to ?? ""} aria-label={ar.timeline.dateTo} className="h-11 w-40 text-start" />
          <button type="submit" className="inline-flex items-center h-11 px-4 rounded-lg bg-primary-gradient text-white text-sm font-medium shadow-sm">
            {ar.common.search}
          </button>
          {(action || entity || range.from || range.to) && (
            <Link href="/audit" className="text-sm text-primary-700 hover:underline">
              {ar.clients.filterClear}
            </Link>
          )}
        </form>

        {range.invalidRange ? (
          <p role="alert" className="m-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            {ar.timeline.invalidDateRange}
          </p>
        ) : rows.length === 0 ? (
          <EmptyState title={ar.audit.title} text={ar.audit.empty} />
        ) : (
          <>
            <div className="overflow-x-auto" tabIndex={0}>
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-start text-xs font-medium text-muted border-b border-line bg-subtle/60">
                    <th scope="col" className="px-4 py-3 font-medium text-start">{ar.audit.colTime}</th>
                    <th scope="col" className="px-4 py-3 font-medium text-start">{ar.audit.colActor}</th>
                    <th scope="col" className="px-4 py-3 font-medium text-start">{ar.audit.colAction}</th>
                    <th scope="col" className="px-4 py-3 font-medium text-start">{ar.audit.colEntity}</th>
                    <th scope="col" className="px-4 py-3 font-medium text-start">{ar.audit.colSummary}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id} className="border-b border-line last:border-0 hover:bg-subtle/60">
                      <td className="px-4 py-3 align-middle whitespace-nowrap">
                        <span dir="ltr">{formatDateCairo(row.createdAt)}</span>{" "}
                        <span dir="ltr" className="text-muted">{formatTimeCairo(row.createdAt)}</span>
                      </td>
                      <td className="px-4 py-3 align-middle max-w-44 truncate" dir="ltr" style={{ textAlign: "right" }}>
                        {row.actorLabel ?? row.actorId ?? "—"}
                      </td>
                      <td className="px-4 py-3 align-middle font-medium text-ink whitespace-nowrap">
                        {ar.audit.actionLabels[row.action] ?? row.action}
                      </td>
                      <td className="px-4 py-3 align-middle text-muted whitespace-nowrap">
                        {row.entity}
                        {row.entityId ? (
                          <span dir="ltr" className="block text-xs">#{row.entityId.slice(0, 8)}</span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 align-middle">
                        <code dir="ltr" className="block max-w-md truncate text-xs text-muted">
                          {summarize(row.summary)}
                        </code>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between gap-4 px-4 py-3 border-t border-line text-sm text-muted">
              <span>
                {ar.audit.showing} <Num value={(pageNum - 1) * 50 + 1} />–<Num value={Math.min(total, pageNum * 50)} /> {ar.audit.of} <Num value={total} />
              </span>
              <div className="flex gap-1">
                {pageNum > 1 ? (
                  <Link href={href(pageNum - 1)} aria-label={ar.clients.previous} className="inline-flex w-10 h-10 items-center justify-center rounded-lg hover:bg-subtle">
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </Link>
                ) : null}
                {pageNum < totalPages ? (
                  <Link href={href(pageNum + 1)} aria-label={ar.clients.next} className="inline-flex w-10 h-10 items-center justify-center rounded-lg hover:bg-subtle">
                    <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                  </Link>
                ) : null}
              </div>
            </div>
          </>
        )}
      </Card>
    </>
  );
}

function summarize(summary: unknown): string {
  if (!summary || typeof summary !== "object") return "—";
  const entries = Object.entries(summary as Record<string, unknown>).filter(
    ([, v]) => v !== null && v !== undefined && v !== "",
  );
  if (!entries.length) return "—";
  return entries.map(([k, v]) => `${k}=${String(v)}`).join(" · ");
}
