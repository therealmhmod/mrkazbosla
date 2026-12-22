"use client";

import { X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Input } from "@/components/ui/input";
import { addDaysToDateString } from "@/lib/dates";
import { ar } from "@/lib/i18n/ar";
import { cn } from "@/lib/utils";

const ALL_TYPES = [
  "attended",
  "no_show",
  "cancelled",
  "assessment",
  "payment",
  "refund",
  "followup",
] as const;

const EVENT_DOT: Record<string, string> = {
  attended: "#15803D",
  no_show: "#B91C1C",
  cancelled: "#78716C",
  assessment: "#B45309",
  payment: "#9A7208",
  refund: "#B91C1C",
  followup: "#1D4ED8",
};

type TimelineFiltersProps = {
  clientId: string;
  view: string;
  activeTypes: string[];
  from: string | null;
  to: string | null;
  invalidRange: boolean;
  todayCairoDate: string;
};

function typeLabel(type: string): string {
  const map = ar.timeline.types as Record<string, string>;
  return map[type] ?? type;
}

function formatShortDate(iso: string): string {
  return iso.split("-").reverse().join("/");
}

export function TimelineFilters({
  clientId,
  view,
  activeTypes,
  from,
  to,
  invalidRange,
  todayCairoDate,
}: TimelineFiltersProps) {
  const router = useRouter();
  const [fromVal, setFromVal] = useState(from ?? "");
  const [toVal, setToVal] = useState(to ?? "");
  const [selectedTypes, setSelectedTypes] = useState<string[]>(activeTypes);
  const [clientError, setClientError] = useState<string | null>(
    invalidRange ? ar.timeline.invalidDateRange : null,
  );

  function buildUrl(next: {
    view?: string;
    from?: string | null;
    to?: string | null;
    types?: string[];
  }): string {
    const params = new URLSearchParams({ tab: "timeline", view: next.view ?? view });
    const types = next.types ?? selectedTypes;
    if (types.length > 0 && types.length < ALL_TYPES.length) {
      params.set("types", types.join(","));
    }
    const f = next.from !== undefined ? next.from : fromVal;
    const t = next.to !== undefined ? next.to : toVal;
    if (f) params.set("from", f);
    if (t) params.set("to", t);
    return `/clients/${clientId}?${params.toString()}`;
  }

  function applyRange(nextFrom: string, nextTo: string, nextTypes = selectedTypes) {
    if (nextFrom && nextTo && nextFrom > nextTo) {
      setClientError(ar.timeline.invalidDateRange);
      return;
    }
    setClientError(null);
    setFromVal(nextFrom);
    setToVal(nextTo);
    router.push(buildUrl({ from: nextFrom || null, to: nextTo || null, types: nextTypes }));
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    applyRange(fromVal, toVal, selectedTypes);
  }

  function onClear() {
    setClientError(null);
    setFromVal("");
    setToVal("");
    router.push(buildUrl({ from: null, to: null }));
  }

  function toggleType(t: string) {
    const next = selectedTypes.includes(t)
      ? selectedTypes.filter((x) => x !== t)
      : [...selectedTypes, t];
    setSelectedTypes(next);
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

  return (
    <div className="flex flex-col gap-3 p-4 border-b border-line">
      <form onSubmit={onSubmit} className="flex flex-wrap items-center gap-3">
        <div
          className="inline-flex rounded-lg bg-subtle p-1 border border-line"
          role="group"
          aria-label={ar.profile.tabs.timeline}
        >
          <Link
            href={buildUrl({ view: "map" })}
            aria-current={view === "map" ? "page" : undefined}
            className={cn(
              "inline-flex h-8 px-3 rounded-md text-sm font-medium items-center",
              view === "map" ? "bg-card text-ink shadow-sm" : "text-muted hover:text-ink",
            )}
          >
            {ar.timeline.mapView}
          </Link>
          <Link
            href={buildUrl({ view: "list" })}
            aria-current={view === "list" ? "page" : undefined}
            className={cn(
              "inline-flex h-8 px-3 rounded-md text-sm font-medium items-center",
              view === "list" ? "bg-card text-ink shadow-sm" : "text-muted hover:text-ink",
            )}
          >
            {ar.timeline.listView}
          </Link>
        </div>

        <div className="inline-flex flex-wrap items-center gap-1.5" role="group" aria-label={ar.timeline.rangeActiveLabel}>
          <button
            type="button"
            onClick={() => applyRange("", "")}
            className={cn(
              "h-9 px-3 rounded-lg border text-xs font-medium transition-colors",
              isAllPreset
                ? "border-primary bg-primary-50 text-primary-700"
                : "border-line bg-card text-muted hover:text-ink hover:bg-subtle",
            )}
          >
            {ar.timeline.presets.all}
          </button>
          <button
            type="button"
            onClick={() => applyRange(last30From, todayCairoDate)}
            className={cn(
              "h-9 px-3 rounded-lg border text-xs font-medium transition-colors",
              is30Preset
                ? "border-primary bg-primary-50 text-primary-700"
                : "border-line bg-card text-muted hover:text-ink hover:bg-subtle",
            )}
          >
            {ar.timeline.presets.last30Days}
          </button>
          <button
            type="button"
            onClick={() => applyRange(last90From, todayCairoDate)}
            className={cn(
              "h-9 px-3 rounded-lg border text-xs font-medium transition-colors",
              is90Preset
                ? "border-primary bg-primary-50 text-primary-700"
                : "border-line bg-card text-muted hover:text-ink hover:bg-subtle",
            )}
          >
            {ar.timeline.presets.last3Months}
          </button>
          <button
            type="button"
            onClick={() => applyRange(yearStart, todayCairoDate)}
            className={cn(
              "h-9 px-3 rounded-lg border text-xs font-medium transition-colors",
              isYearPreset
                ? "border-primary bg-primary-50 text-primary-700"
                : "border-line bg-card text-muted hover:text-ink hover:bg-subtle",
            )}
          >
            {ar.timeline.presets.thisYear}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
            className="h-10 w-40 text-start"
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
            className="h-10 w-40 text-start"
          />
          <button
            type="submit"
            className="inline-flex items-center h-10 px-4 rounded-lg bg-primary-gradient text-white text-sm font-medium shadow-sm"
          >
            {ar.common.search}
          </button>
          <button
            type="button"
            onClick={onClear}
            className="inline-flex items-center h-10 px-3 rounded-lg border border-line bg-card text-sm text-muted hover:text-ink hover:bg-subtle"
          >
            {ar.timeline.clearDates}
          </button>
        </div>

        <fieldset className="flex flex-wrap items-center gap-2 w-full">
          <legend className="sr-only">{ar.timeline.filterLegend}</legend>
          {ALL_TYPES.map((t) => (
            <label
              key={t}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full border border-line bg-card text-sm cursor-pointer"
            >
              <input
                type="checkbox"
                checked={selectedTypes.includes(t)}
                onChange={() => toggleType(t)}
                className="accent-[#9A7208]"
              />
              <span className="w-2 h-2 rounded-full" style={{ background: EVENT_DOT[t] }} aria-hidden="true" />
              {typeLabel(t)}
            </label>
          ))}
        </fieldset>
      </form>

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
  );
}
