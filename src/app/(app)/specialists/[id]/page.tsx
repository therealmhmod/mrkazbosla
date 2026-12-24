import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Avatar } from "@/components/domain/avatar";
import { Phone } from "@/components/domain/format";
import { LifecycleRowActions } from "@/components/domain/lifecycle-action-dialog";
import { SpecialistForm } from "@/components/domain/specialist-form";
import { SpecialistHoursForm } from "@/components/domain/specialist-hours";
import { SpecialistServicesMatrix } from "@/components/domain/specialist-matrix";
import { VoidPayoutButton } from "@/components/domain/void-and-delete-buttons";
import { StatusChip } from "@/components/ui/badge";
import { Card, CardHead } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Money } from "@/components/domain/format";
import { CsvExportButton, PrintButton, RecordPayoutButton } from "@/components/domain/statement-actions";
import { Input } from "@/components/ui/input";
import { getDb } from "@/db";
import {
  getSpecialistById,
  getSpecialistHours,
  getSpecialistServiceMatrix,
} from "@/db/queries/catalog";
import { getSpecialistStatement } from "@/db/queries/finance";
import { formatDateCairo, formatTimeCairo, parseIsoDate, parseSearchParamString, resolveRange } from "@/lib/dates";
import { ar } from "@/lib/i18n/ar";
import { parseToPiasters } from "@/lib/money";
import { cn } from "@/lib/utils";
import { uuidSchema } from "@/lib/validators/core";

export const dynamic = "force-dynamic";

const TABS = [
  { key: "info", label: ar.specialists.tabs.info },
  { key: "services", label: ar.specialists.tabs.services },
  { key: "hours", label: ar.specialists.tabs.hours },
  { key: "statement", label: ar.specialists.tabs.statement },
] as const;

type TabKey = (typeof TABS)[number]["key"];

export default async function SpecialistProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    tab?: string | string[];
    range?: string | string[];
    from?: string | string[];
    to?: string | string[];
  }>;
}) {
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();

  const db = getDb();
  const specialist = await getSpecialistById(db, id);
  if (!specialist) notFound();
  const isTrashed = specialist.deletedAt !== null;
  const isArchived = specialist.archivedAt !== null;

  const sp = await searchParams;
  const tabParam = parseSearchParamString(sp.tab);
  const rangeParam = parseSearchParamString(sp.range) || undefined;
  const fromParam = parseIsoDate(sp.from) ?? undefined;
  const toParam = parseIsoDate(sp.to) ?? undefined;
  const tab: TabKey = TABS.some((t) => t.key === tabParam) ? (tabParam as TabKey) : "info";

  let content: React.ReactNode;
  if (tab === "info") {
    content = (
      <div className="flex flex-col gap-4">
        <Card className="p-6">
          <SpecialistForm
            initial={{
              id: specialist.id,
              name: specialist.name,
              specialty: specialist.specialty,
              phone: specialist.phone ?? "",
              email: specialist.email ?? "",
              color: specialist.color,
              active: specialist.active,
            }}
          />
        </Card>
        <div className="flex justify-end">
          <LifecycleRowActions
            entityKind="specialist"
            entityId={specialist.id}
            entityName={specialist.name}
            state={isTrashed ? "trash" : isArchived ? "archived" : "active"}
          />
        </div>
      </div>
    );
  } else if (tab === "services") {
    const matrix = await getSpecialistServiceMatrix(db, specialist.id);
    content = (
      <Card className="overflow-hidden pb-2">
        <SpecialistServicesMatrix
          specialistId={specialist.id}
          rows={matrix.map((row) => ({
            serviceId: row.service.id,
            serviceName: row.service.name,
            price: row.service.price,
            specialistShare: row.specialistShare,
            available: row.available,
          }))}
        />
      </Card>
    );
  } else if (tab === "hours") {
    const hours = await getSpecialistHours(db, specialist.id);
    content = (
      <Card className="overflow-hidden pb-2">
        <SpecialistHoursForm
          specialistId={specialist.id}
          days={hours.map((h) => ({
            dayOfWeek: h.dayOfWeek,
            isDayOff: h.isDayOff,
            startTime: h.startTime,
            endTime: h.endTime,
          }))}
        />
      </Card>
    );
  } else {
    const rangePreset = rangeParam ?? "month";
    const range = resolveRange(rangePreset, fromParam, toParam);
    const statement = await getSpecialistStatement(db, specialist.id, range.fromInstant, range.toExclusive);
    const rangeHref = (patch: Record<string, string | null>) => {
      const params = new URLSearchParams({ tab: "statement", range: rangePreset });
      if (fromParam) params.set("from", fromParam);
      if (toParam) params.set("to", toParam);
      for (const [k, v] of Object.entries(patch)) {
        if (v === null) params.delete(k);
        else params.set(k, v);
      }
      return `/specialists/${specialist.id}?${params.toString()}`;
    };
    content = (
      <div id="print-area" className="flex flex-col gap-6">
        <div className="print-only hidden items-center justify-between border-b border-line pb-4">
          <div>
            <p className="font-bold">{ar.appName}</p>
            <p className="text-xs text-muted">{ar.statement.title}</p>
          </div>
          <div className="text-end text-sm">
            <p className="font-semibold">{specialist.name}</p>
            <p className="text-muted" dir="ltr">
              {range.fromDate.split("-").reverse().join("/")} – {range.toDate.split("-").reverse().join("/")}
            </p>
          </div>
        </div>

        <form method="get" className="no-print flex flex-wrap items-center gap-3">
          <input type="hidden" name="tab" value="statement" />
          <div className="inline-flex rounded-lg bg-subtle p-1 border border-line" role="group" aria-label={ar.statement.title}>
            {(
              [
                ["week", ar.finance.rangeWeek],
                ["month", ar.finance.rangeMonth],
                ["custom", ar.finance.rangeCustom],
              ] as const
            ).map(([key, label]) => (
              <Link
                key={key}
                href={rangeHref({ range: key })}
                aria-current={rangePreset === key ? "page" : undefined}
                className={cn(
                  "inline-flex h-8 px-3 rounded-md text-sm font-medium items-center",
                  rangePreset === key ? "bg-card text-ink shadow-sm" : "text-muted hover:text-ink",
                )}
              >
                {label}
              </Link>
            ))}
          </div>
          {rangePreset === "custom" ? (
            <div className="flex items-center gap-2">
              <input type="hidden" name="range" value="custom" />
              <Input type="date" dir="ltr" name="from" defaultValue={fromParam ?? range.fromDate} aria-label={ar.statement.date} className="h-10 w-40 text-start" />
              <span className="text-muted">{ar.specialists.to}</span>
              <Input type="date" dir="ltr" name="to" defaultValue={toParam ?? range.toDate} aria-label={ar.statement.date} className="h-10 w-40 text-start" />
              <button type="submit" className="inline-flex items-center h-10 px-4 rounded-lg bg-primary-gradient text-white text-sm font-medium shadow-sm">
                {ar.common.search}
              </button>
            </div>
          ) : (
            <span className="text-sm text-muted" dir="ltr">
              {range.fromDate.split("-").reverse().join("/")} – {range.toDate.split("-").reverse().join("/")}
            </span>
          )}
          <div className="flex-1" />
          <PrintButton />
          <CsvExportButton
            specialistName={specialist.name}
            rows={statement.sessions.map((r) => ({
              dateLabel: formatDateCairo(r.session.attendedAt),
              clientName: r.clientName,
              serviceName: r.serviceName,
              finalPrice: parseToPiasters(r.session.snapshotFinalPrice),
              share: parseToPiasters(r.session.snapshotSpecialistShare),
            }))}
          />
          <RecordPayoutButton specialistId={specialist.id} remainingPiasters={statement.remainingAllTime} />
        </form>

        <div className="grid gap-4 sm:grid-cols-3">
          {[
            [ar.statement.earnedTotal, statement.earned, "text-ink"],
            [ar.statement.paidTotal, statement.paidInRange, "text-green-700"],
            [ar.statement.remaining, statement.remainingInRange, "text-accent-700"],
          ].map(([label, value, cls]) => (
            <Card key={label as string}>
              <div className="p-5">
                <p className="text-sm text-muted">{label}</p>
                <p className={cn("text-2xl font-bold mt-1", cls as string)}>
                  <Money piasters={value as number} />
                </p>
              </div>
            </Card>
          ))}
        </div>
        <p className="text-sm text-muted no-print">
          {ar.statement.remainingAllTime}: <Money piasters={statement.remainingAllTime} className="font-semibold text-ink" />
        </p>

        <Card className="overflow-hidden">
          {statement.sessions.length === 0 ? (
            <EmptyState title={ar.statement.sessionsTableTitle} text={ar.statement.emptySessions} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-start text-xs font-medium text-muted border-b border-line bg-subtle/60">
                    <th scope="col" className="px-4 py-3 font-medium text-start">{ar.statement.colDate}</th>
                    <th scope="col" className="px-4 py-3 font-medium text-start">{ar.statement.colClient}</th>
                    <th scope="col" className="px-4 py-3 font-medium text-start">{ar.statement.colService}</th>
                    <th scope="col" className="px-4 py-3 font-medium text-start">{ar.statement.colFinalPrice}</th>
                    <th scope="col" className="px-4 py-3 font-medium text-start">{ar.statement.colShare}</th>
                  </tr>
                </thead>
                <tbody>
                  {statement.sessions.map((r) => (
                    <tr key={r.session.id} className="border-b border-line">
                      <td className="px-4 py-3 align-middle">
                        <span dir="ltr">{formatDateCairo(r.session.attendedAt)}</span>{" "}
                        <span dir="ltr" className="text-muted">{formatTimeCairo(r.session.attendedAt)}</span>
                      </td>
                      <td className="px-4 py-3 align-middle font-medium text-ink">{r.clientName}</td>
                      <td className="px-4 py-3 align-middle text-muted">{r.serviceName}</td>
                      <td className="px-4 py-3 align-middle">
                        <Money piasters={parseToPiasters(r.session.snapshotFinalPrice)} />
                      </td>
                      <td className="px-4 py-3 align-middle font-semibold">
                        <Money piasters={parseToPiasters(r.session.snapshotSpecialistShare)} />
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-subtle font-semibold">
                    <td className="px-4 py-3" colSpan={3}>
                      {ar.statement.totalRow} (<span dir="ltr">{statement.sessions.length}</span> {ar.statement.sessionsWord})
                    </td>
                    <td className="px-4 py-3">
                      <Money piasters={statement.sessions.reduce((s, r) => s + parseToPiasters(r.session.snapshotFinalPrice), 0)} />
                    </td>
                    <td className="px-4 py-3">
                      <Money piasters={statement.earned} />
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card>
          <CardHead title={ar.statement.payoutsTitle} />
          {statement.payoutsInRange.length === 0 ? (
            <p className="px-5 pb-5 text-sm text-muted">{ar.statement.noPayouts}</p>
          ) : (
            <ul className="px-5 pb-4 text-sm divide-y divide-line">
              {statement.payoutsInRange.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span>
                      <span dir="ltr">{formatDateCairo(p.paidAt)}</span> ·{" "}
                      {ar.billing.methods[p.method as keyof typeof ar.billing.methods]}
                    </span>
                    {p.voidedAt ? (
                      <span className="rounded-md bg-red-100 px-1.5 py-0.5 text-xs font-medium text-red-700">
                        {ar.lifecycle.badges.voided}
                      </span>
                    ) : null}
                    {p.voidReason ? (
                      <span className="text-xs text-muted">({p.voidReason})</span>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2">
                    <Money
                      piasters={parseToPiasters(p.amount)}
                      className={cn("font-semibold", p.voidedAt && "line-through text-muted")}
                    />
                    {!p.voidedAt ? <VoidPayoutButton payoutId={p.id} /> : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    );
  }

  return (
    <>
      <Link
        href={isTrashed ? "/specialists?view=trash" : isArchived ? "/specialists?view=archived" : "/specialists"}
        className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink mb-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded"
      >
        <ChevronRight className="w-4 h-4" aria-hidden="true" />
        {ar.specialists.backToList}
      </Link>

      {isTrashed ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
          <span>{ar.lifecycle.banners.specialistTrashed}</span>
          <LifecycleRowActions
            entityKind="specialist"
            entityId={specialist.id}
            entityName={specialist.name}
            state="trash"
            redirectOnChange="/specialists?view=trash"
          />
        </div>
      ) : isArchived ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <span>{ar.lifecycle.banners.specialistArchived}</span>
          <LifecycleRowActions
            entityKind="specialist"
            entityId={specialist.id}
            entityName={specialist.name}
            state="archived"
          />
        </div>
      ) : null}

      <Card className="mb-6">
        <div className="flex flex-wrap items-center gap-4 p-5">
          <Avatar name={specialist.name} color={specialist.color} className="w-14 h-14 text-base" />
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold text-ink">{specialist.name}</h1>
              <StatusChip
                statusKey={specialist.active ? "active" : "paused"}
                label={specialist.active ? ar.statusLabels.active : ar.statusLabels.paused}
              />
            </div>
            <p className="text-sm text-muted mt-1">
              {specialist.specialty}
              {specialist.phone ? (
                <>
                  {" · "}
                  <Phone value={specialist.phone} />
                </>
              ) : null}
            </p>
          </div>
        </div>
      </Card>

      <nav className="flex gap-1 border-b border-line overflow-x-auto mb-6" aria-label={ar.specialists.title}>
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`/specialists/${specialist.id}?tab=${t.key}`}
            aria-current={tab === t.key ? "page" : undefined}
            className={cn(
              "inline-flex items-center px-4 h-11 text-sm font-medium border-b-2 -mb-px whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
              tab === t.key
                ? "border-primary text-primary-700"
                : "border-transparent text-muted hover:text-ink",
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
