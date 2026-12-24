"use client";

import { X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Money, Num } from "@/components/domain/format";
import { dispatchNavStart } from "@/components/domain/navigation-progress";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { SkeletonTimelineLanes } from "@/components/ui/skeleton";
import { addDaysToDateString } from "@/lib/dates";
import { ar } from "@/lib/i18n/ar";
import { cn } from "@/lib/utils";

import { EventDetailsPanel } from "./event-details-panel";
import { EventShapeGlyph, getEventVisual } from "./event-marker";
import { TimelineList } from "./timeline-list";
import { TimelineMindMapLazy } from "./timeline-mindmap-lazy";
import { TimelineSwimlanes } from "./timeline-swimlanes";
import {
  TIMELINE_FILTER_TYPES,
  type TimelineEventItem,
  type TimelineOverviewPayload,
  type TimelineViewMode,
} from "./timeline-types";

function formatShortDate(iso: string): string {
  return iso.split("-").reverse().join("/");
}

export function TimelineWorkspace({
  data,
  view,
  activeTypes,
  from,
  to,
  invalidRange,
  todayCairoDate,
}: {
  data: TimelineOverviewPayload;
  view: TimelineViewMode;
  activeTypes: string[];
  from: string | null;
  to: string | null;
  invalidRange: boolean;
  todayCairoDate: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [fromVal, setFromVal] = useState(from ?? "");
  const [toVal, setToVal] = useState(to ?? "");
  const [clientError, setClientError] = useState<string | null>(
    invalidRange ? ar.timeline.invalidDateRange : null,
  );
  const [selectedEvent, setSelectedEvent] = useState<TimelineEventItem | null>(null);

  function buildUrl(next: {
    view?: TimelineViewMode;
    from?: string | null;
    to?: string | null;
    types?: string[];
  }): string {
    const v = next.view ?? view;
    const params = new URLSearchParams({ tab: "timeline" });
    if (v !== "swimlanes") params.set("view", v);
    const types = next.types ?? activeTypes;
    if (types.length > 0 && types.length < TIMELINE_FILTER_TYPES.length) {
      params.set("types", types.join(","));
    }
    const f = next.from !== undefined ? next.from : from;
    const t = next.to !== undefined ? next.to : to;
    if (f) params.set("from", f);
    if (t) params.set("to", t);
    return `/clients/${data.clientId}?${params.toString()}`;
  }

  function navigateTimeline(url: string) {
    dispatchNavStart();
    startTransition(() => {
      router.push(url);
    });
  }

  function applyRange(nextFrom: string, nextTo: string) {
    if (nextFrom && nextTo && nextFrom > nextTo) {
      setClientError(ar.timeline.invalidDateRange);
      return;
    }
    setClientError(null);
    setFromVal(nextFrom);
    setToVal(nextTo);
    navigateTimeline(buildUrl({ from: nextFrom || null, to: nextTo || null }));
  }

  function onClear() {
    setClientError(null);
    setFromVal("");
    setToVal("");
    navigateTimeline(buildUrl({ from: null, to: null }));
  }

  function toggleLegendType(type: string) {
    const isOn = activeTypes.includes(type);
    let next: string[];
    if (isOn) {
      next = activeTypes.filter((t) => t !== type);
      if (next.length === 0) next = [...TIMELINE_FILTER_TYPES];
    } else {
      next = [...activeTypes, type];
    }
    navigateTimeline(buildUrl({ types: next }));
  }

  const last30From = addDaysToDateString(todayCairoDate, -29);
  const last90From = addDaysToDateString(todayCairoDate, -89);
  const yearStart = `${todayCairoDate.slice(0, 4)}-01-01`;

  const isAllPreset = !from && !to;
  const is30Preset = from === last30From && to === todayCairoDate;
  const is90Preset = from === last90From && to === todayCairoDate;
  const isYearPreset = from === yearStart && to === todayCairoDate;

  const hasActiveRange = Boolean((from || to) && !invalidRange);
  const activeChipText =
    from && to
      ? `${formatShortDate(from)} – ${formatShortDate(to)}`
      : from
        ? `${ar.timeline.rangeFromOnly} ${formatShortDate(from)}`
        : to
          ? `${ar.timeline.rangeToOnly} ${formatShortDate(to)}`
          : "";

  const displayError = clientError ?? (invalidRange ? ar.timeline.invalidDateRange : null);
  const { summary } = data;
  const filterQuery = { from, to, types: activeTypes };

  return (
    <div className="flex flex-col gap-4">
      {/* Compact Summary Strip */}
      <Card>
        <div
          className="px-4 py-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm"
          data-testid="timeline-summary-strip"
        >
          <div>
            <span className="text-xs text-muted block">{ar.timeline.summaryRegistered}</span>
            <span className="font-semibold text-ink" dir="ltr">{summary.registrationDate}</span>
          </div>
          <div className="h-7 w-px bg-line hidden sm:block" aria-hidden="true" />
          <div className="flex items-center gap-4">
            <div>
              <span className="text-xs text-muted block">{ar.timeline.summaryAttended}</span>
              <span className="font-bold text-green-700"><Num value={summary.attended} /></span>
            </div>
            <div>
              <span className="text-xs text-muted block">{ar.timeline.summaryNoShow}</span>
              <span className="font-bold text-red-700"><Num value={summary.noShow} /></span>
            </div>
            <div>
              <span className="text-xs text-muted block">{ar.timeline.summaryCancelled}</span>
              <span className="font-bold text-muted"><Num value={summary.cancelled} /></span>
            </div>
          </div>
          <div className="h-7 w-px bg-line hidden sm:block" aria-hidden="true" />
          <div>
            <span className="text-xs text-muted block">{ar.timeline.summaryAssessments}</span>
            <span className="font-semibold text-amber-800"><Num value={summary.assessments} /></span>
          </div>
          <div className="h-7 w-px bg-line hidden sm:block" aria-hidden="true" />
          <div>
            <span className="text-xs text-muted block">{ar.timeline.summaryBalance}</span>
            <Money
              piasters={summary.balancePiasters}
              className={cn(
                "font-bold",
                summary.balancePiasters < 0
                  ? "text-red-700"
                  : summary.balancePiasters > 0
                    ? "text-green-700"
                    : "text-ink",
              )}
            />
          </div>
          {summary.currentSpecialists.length > 0 ? (
            <>
              <div className="h-7 w-px bg-line hidden md:block" aria-hidden="true" />
              <div className="min-w-0">
                <span className="text-xs text-muted block">{ar.timeline.summarySpecialists}</span>
                <div className="flex flex-wrap items-center gap-2 mt-0.5">
                  {summary.currentSpecialists.map((s) => (
                    <span key={s.id} className="inline-flex items-center gap-1 text-xs font-medium text-ink">
                      <span className="w-2 h-2 rounded-full" style={{ background: s.color }} aria-hidden="true" />
                      {s.name}
                    </span>
                  ))}
                </div>
              </div>
            </>
          ) : null}
        </div>
      </Card>

      <Card className="overflow-hidden">
        {/* Controls Bar: Segmented 3-view + Presets + Date Inputs + Clear */}
        <div className="flex flex-col gap-3 p-4 border-b border-line">
          <div className="flex flex-wrap items-center gap-3">
            <div
              className="inline-flex rounded-lg bg-subtle p-1 border border-line"
              role="group"
              aria-label={ar.profile.tabs.timeline}
            >
              {(
                [
                  ["swimlanes", ar.timeline.swimlanesView],
                  ["map", ar.timeline.mapView],
                  ["list", ar.timeline.listView],
                ] as const
              ).map(([key, label]) => (
                <Link
                  key={key}
                  href={buildUrl({ view: key })}
                  aria-current={view === key ? "page" : undefined}
                  className={cn(
                    "inline-flex h-8 px-3 rounded-md text-sm font-medium items-center transition-colors",
                    view === key ? "bg-card text-ink shadow-sm" : "text-muted hover:text-ink",
                  )}
                >
                  {label}
                </Link>
              ))}
            </div>

            <div className="inline-flex flex-wrap items-center gap-1.5" role="group" aria-label={ar.timeline.rangeActiveLabel}>
              {(
                [
                  [ar.timeline.presets.all, isAllPreset, "", ""],
                  [ar.timeline.presets.last30Days, is30Preset, last30From, todayCairoDate],
                  [ar.timeline.presets.last3Months, is90Preset, last90From, todayCairoDate],
                  [ar.timeline.presets.thisYear, isYearPreset, yearStart, todayCairoDate],
                ] as const
              ).map(([label, active, f, t]) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => applyRange(f, t)}
                  className={cn(
                    "h-9 px-3 rounded-lg border text-xs font-medium transition-colors",
                    active
                      ? "border-primary bg-primary-50 text-primary-700"
                      : "border-line bg-card text-muted hover:text-ink hover:bg-subtle",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                applyRange(fromVal, toVal);
              }}
              className="flex flex-wrap items-center gap-2"
            >
              <Input
                type="date"
                dir="ltr"
                name="from"
                value={fromVal}
                onChange={(e) => {
                  setFromVal(e.target.value);
                  setClientError(null);
                }}
                aria-label={ar.timeline.dateFrom}
                className="h-9 w-36 text-start text-xs"
              />
              <Input
                type="date"
                dir="ltr"
                name="to"
                value={toVal}
                onChange={(e) => {
                  setToVal(e.target.value);
                  setClientError(null);
                }}
                aria-label={ar.timeline.dateTo}
                className="h-9 w-36 text-start text-xs"
              />
              <button
                type="submit"
                className="inline-flex items-center h-9 px-3.5 rounded-lg bg-primary-gradient text-white text-xs font-medium shadow-sm"
              >
                {ar.common.search}
              </button>
              <button
                type="button"
                onClick={onClear}
                className="inline-flex items-center h-9 px-3 rounded-lg border border-line bg-card text-xs text-muted hover:text-ink hover:bg-subtle"
              >
                {ar.timeline.clearDates}
              </button>
            </form>
          </div>

          {/* Interactive Legend (Icon + Shape + Color + Toggle Filter) */}
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label={ar.timeline.filterLegend}>
            {TIMELINE_FILTER_TYPES.map((t) => {
              const active = activeTypes.includes(t);
              const v = getEventVisual(t);
              return (
                <button
                  key={t}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleLegendType(t)}
                  className={cn(
                    "inline-flex items-center gap-1.5 h-8 px-2.5 rounded-full border text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
                    active
                      ? "border-line bg-card text-ink shadow-2xs"
                      : "border-dashed border-line/80 bg-subtle/60 text-muted opacity-65",
                  )}
                >
                  <EventShapeGlyph type={t} />
                  <span>{v.label}</span>
                </button>
              );
            })}
          </div>

          {hasActiveRange ? (
            <div className="flex flex-wrap items-center gap-2">
              <span
                data-testid="timeline-active-range-chip"
                className="inline-flex items-center gap-2 rounded-full bg-primary-50 border border-primary/30 px-3 py-1 text-xs font-medium text-primary-700"
              >
                <span>{ar.timeline.rangeActiveLabel}:</span>
                <span dir="ltr">{activeChipText}</span>
                <button
                  type="button"
                  onClick={onClear}
                  aria-label="إزالة فلتر التاريخ"
                  className="inline-flex items-center justify-center rounded-full hover:bg-primary/10 p-0.5"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </span>
            </div>
          ) : null}

          {displayError ? (
            <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {displayError}
            </p>
          ) : null}
        </div>

        {/* Active View Body */}
        <div
          aria-busy={isPending || undefined}
          className={cn("transition-opacity", isPending && "opacity-60 pointer-events-none")}
        >
          {isPending ? (
            <SkeletonTimelineLanes />
          ) : displayError ? null : data.buckets.length === 0 ? (
            <EmptyState title={ar.profile.tabs.timeline} text={ar.timeline.empty} />
          ) : view === "swimlanes" ? (
            <TimelineSwimlanes
              clientId={data.clientId}
              lanes={data.lanes}
              months={data.months}
              buckets={data.buckets}
              transfers={data.transfers}
              filterQuery={filterQuery}
              onSelectEvent={setSelectedEvent}
            />
          ) : view === "map" ? (
            <TimelineMindMapLazy
              clientId={data.clientId}
              clientName={data.clientName}
              registrationDate={data.summary.registrationDate}
              lanes={data.lanes}
              buckets={data.buckets}
              transfers={data.transfers}
              filterQuery={filterQuery}
              onSelectEvent={setSelectedEvent}
            />
          ) : (
            <TimelineList
              clientId={data.clientId}
              initialEvents={data.initialListEvents}
              initialNextCursor={data.initialListNextCursor}
              filterQuery={filterQuery}
              onSelectEvent={setSelectedEvent}
            />
          )}
        </div>

        <p className="px-4 py-2.5 border-t border-line text-xs text-muted bg-subtle/40">
          {ar.timeline.legendNote}
        </p>
      </Card>

      <EventDetailsPanel
        clientId={data.clientId}
        event={selectedEvent}
        onClose={() => setSelectedEvent(null)}
      />
    </div>
  );
}
