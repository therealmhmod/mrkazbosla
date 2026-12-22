"use client";

import { Loader2 } from "lucide-react";
import { useState } from "react";

import { ar } from "@/lib/i18n/ar";
import { formatMoney, parseToPiasters } from "@/lib/money";

import {
  EventShapeGlyph,
  formatCairoMonthLabel,
  formatIsoDateTimeCairo,
  formatTimelineEventTitle,
} from "./event-marker";
import type { TimelineEventItem } from "./timeline-types";

export function TimelineList({
  clientId,
  initialEvents,
  initialNextCursor,
  filterQuery,
  onSelectEvent,
}: {
  clientId: string;
  initialEvents: TimelineEventItem[];
  initialNextCursor: string | null;
  filterQuery: { from: string | null; to: string | null; types: string[] };
  onSelectEvent: (event: TimelineEventItem) => void;
}) {
  const [events, setEvents] = useState<TimelineEventItem[]>(initialEvents);
  const [nextCursor, setNextCursor] = useState<string | null>(initialNextCursor);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  async function loadMore() {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    setLoadError(null);
    try {
      const params = new URLSearchParams({ cursor: nextCursor, order: "desc", limit: "50" });
      if (filterQuery.from) params.set("from", filterQuery.from);
      if (filterQuery.to) params.set("to", filterQuery.to);
      if (filterQuery.types.length > 0) params.set("types", filterQuery.types.join(","));
      const res = await fetch(`/api/clients/${clientId}/timeline/events?${params.toString()}`);
      if (!res.ok) throw new Error("LOAD_FAILED");
      const data = (await res.json()) as { events: TimelineEventItem[]; nextCursor: string | null };
      setEvents((prev) => [...prev, ...(data.events ?? [])]);
      setNextCursor(data.nextCursor ?? null);
    } catch {
      setLoadError(ar.timeline.loadError);
    } finally {
      setLoadingMore(false);
    }
  }

  // Group events by Cairo YYYY-MM preserving newest-first order.
  const groups: Array<{ month: string; items: TimelineEventItem[] }> = [];
  for (const ev of events) {
    const { date } = formatIsoDateTimeCairo(ev.eventAt);
    const [dd, mm, yyyy] = date.split("/");
    void dd;
    const monthKey = `${yyyy}-${mm}`;
    const last = groups[groups.length - 1];
    if (last && last.month === monthKey) {
      last.items.push(ev);
    } else {
      groups.push({ month: monthKey, items: [ev] });
    }
  }

  return (
    <div className="divide-y divide-line" data-testid="timeline-list">
      {groups.map((group) => (
        <section key={group.month}>
          <h3 className="sticky top-16 z-10 bg-subtle/95 backdrop-blur px-5 py-2 text-xs font-semibold text-muted border-b border-line">
            {formatCairoMonthLabel(group.month)} ({group.items.length})
          </h3>
          <ul className="divide-y divide-line/70">
            {group.items.map((ev) => {
              const { date, time } = formatIsoDateTimeCairo(ev.eventAt);
              return (
                <li key={ev.id}>
                  <button
                    type="button"
                    onClick={() => onSelectEvent(ev)}
                    className="w-full px-5 py-3 flex flex-wrap sm:flex-nowrap items-center gap-3 text-start hover:bg-subtle/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40 transition-colors"
                  >
                    <span className="w-28 shrink-0 text-xs font-semibold text-muted" dir="ltr">
                      {date} · {time}
                    </span>
                    <EventShapeGlyph type={ev.eventType} />
                    <span className="flex-1 min-w-0 text-sm font-medium text-ink truncate">
                      {formatTimelineEventTitle(ev)}
                    </span>
                    {ev.specialistName ? (
                      <span className="text-xs text-muted whitespace-nowrap">{ev.specialistName}</span>
                    ) : null}
                    {ev.amount ? (
                      <span className="text-xs font-semibold text-primary-700 whitespace-nowrap" dir="ltr">
                        {formatMoney(parseToPiasters(ev.amount))}
                      </span>
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      {loadError ? (
        <div className="p-4 text-center text-sm text-red-700 flex items-center justify-center gap-3">
          <span>{loadError}</span>
          <button type="button" onClick={loadMore} className="underline font-medium text-primary-700">
            {ar.common.retry}
          </button>
        </div>
      ) : null}

      {nextCursor ? (
        <div className="p-4 flex justify-center">
          <button
            type="button"
            disabled={loadingMore}
            onClick={loadMore}
            className="inline-flex items-center gap-2 h-10 px-5 rounded-lg border border-line bg-card text-sm font-medium text-ink hover:bg-subtle disabled:opacity-50"
          >
            {loadingMore ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : null}
            {ar.timeline.loadMore}
          </button>
        </div>
      ) : null}
    </div>
  );
}
