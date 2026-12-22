"use client";

import { ArrowLeftRight, ChevronDown, ChevronUp, Loader2 } from "lucide-react";
import { useState } from "react";

import { ar } from "@/lib/i18n/ar";
import { cn } from "@/lib/utils";

import {
  EventShapeGlyph,
  formatCairoMonthLabel,
  formatIsoDateTimeCairo,
  formatTimelineEventTitle,
} from "./event-marker";
import type {
  TimelineEventItem,
  TimelineLane,
  TimelineMonthBucket,
  TimelineTransfer,
} from "./timeline-types";

type ClusterKey = string; // `${laneKey}|${month}`

export function TimelineSwimlanes({
  clientId,
  lanes,
  months,
  buckets,
  transfers,
  filterQuery,
  onSelectEvent,
}: {
  clientId: string;
  lanes: TimelineLane[];
  months: string[]; // oldest first -> rendered RIGHT to LEFT in RTL
  buckets: TimelineMonthBucket[];
  transfers: TimelineTransfer[];
  filterQuery: { from: string | null; to: string | null; types: string[] };
  onSelectEvent: (event: TimelineEventItem) => void;
}) {
  const [expandedKey, setExpandedKey] = useState<ClusterKey | null>(null);
  const [loadedClusters, setLoadedClusters] = useState<Record<ClusterKey, TimelineEventItem[]>>({});
  const [loadingKey, setLoadingKey] = useState<ClusterKey | null>(null);
  const [clusterError, setClusterError] = useState<Record<ClusterKey, string>>({});

  const bucketMap = new Map<ClusterKey, TimelineMonthBucket>();
  for (const b of buckets) {
    bucketMap.set(`${b.laneKey}|${b.month}`, b);
  }

  async function toggleCluster(lane: TimelineLane, month: string) {
    const key: ClusterKey = `${lane.laneKey}|${month}`;
    if (expandedKey === key) {
      setExpandedKey(null);
      return;
    }
    setExpandedKey(key);
    if (loadedClusters[key]) return;

    setLoadingKey(key);
    setClusterError((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    try {
      const params = new URLSearchParams({ month, order: "asc", limit: "200" });
      if (lane.isGeneral) params.set("general", "1");
      else if (lane.specialistId) params.set("specialistId", lane.specialistId);
      if (filterQuery.from) params.set("from", filterQuery.from);
      if (filterQuery.to) params.set("to", filterQuery.to);
      if (filterQuery.types.length > 0) params.set("types", filterQuery.types.join(","));

      const res = await fetch(`/api/clients/${clientId}/timeline/events?${params.toString()}`);
      if (!res.ok) throw new Error("LOAD_FAILED");
      const data = (await res.json()) as { events: TimelineEventItem[] };
      setLoadedClusters((prev) => ({ ...prev, [key]: data.events ?? [] }));
    } catch {
      setClusterError((prev) => ({ ...prev, [key]: ar.timeline.loadError }));
    } finally {
      setLoadingKey(null);
    }
  }

  const transferAfterLane = new Map<string, TimelineTransfer[]>();
  for (const t of transfers) {
    const list = transferAfterLane.get(t.fromId) ?? [];
    list.push(t);
    transferAfterLane.set(t.fromId, list);
  }

  return (
    <div
      className="overflow-x-auto"
      tabIndex={0}
      aria-label={ar.timeline.swimlanesView}
      data-testid="timeline-swimlanes"
    >
      <div className="min-w-max">
        {/* Sticky RTL Time Axis: oldest at the RIGHT (start), newest at the LEFT (end) */}
        <div className="flex border-b border-line bg-subtle/90 sticky top-0 z-10">
          <div className="w-52 sm:w-60 shrink-0 px-4 py-3 text-xs font-semibold text-muted border-e border-line bg-subtle sticky start-0 z-20">
            {ar.specialists.title}
          </div>
          <div className="flex items-center" data-testid="timeline-axis">
            {months.map((month) => (
              <div
                key={month}
                data-month={month}
                data-testid="timeline-axis-month"
                className="w-40 shrink-0 px-3 py-3 text-center text-xs font-semibold text-ink border-e border-line/70"
              >
                {formatCairoMonthLabel(month)}
              </div>
            ))}
          </div>
        </div>

        {/* Specialist Lanes + General Lane */}
        {lanes.map((lane) => {
          const laneTransfers = lane.specialistId ? (transferAfterLane.get(lane.specialistId) ?? []) : [];
          return (
            <div key={lane.laneKey}>
              <div className="flex border-b border-line hover:bg-subtle/30 transition-colors">
                {/* Sticky Lane Header */}
                <div className="w-52 sm:w-60 shrink-0 p-3.5 border-e border-line bg-card sticky start-0 z-10 flex flex-col gap-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ background: lane.color }}
                      aria-hidden="true"
                    />
                    <p className="text-sm font-semibold text-ink truncate">{lane.name}</p>
                  </div>
                  <p className="text-xs text-muted truncate">{lane.specialty}</p>
                  <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[11px]">
                    {!lane.isGeneral ? (
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 font-medium",
                          lane.status === "ongoing"
                            ? "bg-green-50 text-green-700 border border-green-200"
                            : "bg-stone-100 text-stone-600 border border-stone-200",
                        )}
                      >
                        {lane.status === "ongoing" ? ar.timeline.ongoing : ar.timeline.ended}
                      </span>
                    ) : null}
                    <span className="text-muted">
                      <span dir="ltr">{lane.isGeneral ? lane.totalEvents : lane.sessionsCount}</span>{" "}
                      {lane.isGeneral ? ar.timeline.clusterEvents : ar.timeline.clusterSessions}
                    </span>
                  </div>
                  {lane.firstDate && lane.lastDate ? (
                    <p className="text-[11px] text-muted" dir="ltr">
                      {lane.firstDate.split("-").reverse().join("/")} –{" "}
                      {lane.lastDate.split("-").reverse().join("/")}
                    </p>
                  ) : null}
                </div>

                {/* Month Cells along Shared Time Axis */}
                <div className="flex items-stretch">
                  {months.map((month) => {
                    const key: ClusterKey = `${lane.laneKey}|${month}`;
                    const bucket = bucketMap.get(key);
                    if (!bucket) {
                      return (
                        <div
                          key={month}
                          className="w-40 shrink-0 px-2 py-3 border-e border-line/50 flex items-center justify-center"
                        >
                          <span className="w-full h-px bg-line/60" aria-hidden="true" />
                        </div>
                      );
                    }

                    const isCluster = bucket.count > 3;
                    const isExpanded = expandedKey === key;
                    const clusterItems = loadedClusters[key];

                    return (
                      <div
                        key={month}
                        className="w-40 shrink-0 p-2 border-e border-line/50 flex flex-col justify-center gap-1.5"
                      >
                        {!isCluster ? (
                          <div className="flex flex-col gap-1.5">
                            {bucket.previewEvents.map((ev) => {
                              const { date } = formatIsoDateTimeCairo(ev.eventAt);
                              return (
                                <button
                                  key={ev.id}
                                  type="button"
                                  data-testid="timeline-marker"
                                  onClick={() => onSelectEvent(ev)}
                                  className="flex items-center gap-2 w-full rounded-lg border border-line bg-card px-2 py-1.5 text-start hover:border-primary/50 hover:bg-primary-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 transition-colors"
                                >
                                  <EventShapeGlyph type={ev.eventType} />
                                  <span className="min-w-0 flex-1">
                                    <span className="block text-xs font-medium text-ink truncate">
                                      {formatTimelineEventTitle(ev)}
                                    </span>
                                    <span className="block text-[10px] text-muted" dir="ltr">
                                      {date.slice(0, 5)}
                                    </span>
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="flex flex-col gap-1.5">
                            <button
                              type="button"
                              data-testid="timeline-cluster-chip"
                              aria-expanded={isExpanded}
                              onClick={() => toggleCluster(lane, month)}
                              className={cn(
                                "inline-flex items-center justify-between gap-1.5 w-full rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
                                isExpanded
                                  ? "border-primary bg-primary-50 text-primary-700"
                                  : "border-primary/40 bg-card text-ink hover:bg-primary-50/50",
                              )}
                            >
                              <span>
                                <span dir="ltr">{bucket.count}</span>{" "}
                                {bucket.attendedCount === bucket.count
                                  ? ar.timeline.clusterSessions
                                  : ar.timeline.clusterEvents}
                              </span>
                              {isExpanded ? (
                                <ChevronUp className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              )}
                            </button>

                            {isExpanded ? (
                              <div className="rounded-lg border border-line bg-subtle p-1.5 flex flex-col gap-1 max-h-56 overflow-y-auto">
                                {loadingKey === key ? (
                                  <div className="flex items-center justify-center gap-1.5 py-3 text-xs text-muted">
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                                    {ar.timeline.loadingEvents}
                                  </div>
                                ) : clusterError[key] ? (
                                  <div className="p-2 text-xs text-red-700 flex flex-col gap-1">
                                    <span>{clusterError[key]}</span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setExpandedKey(null);
                                        void toggleCluster(lane, month);
                                      }}
                                      className="text-primary-700 underline text-start"
                                    >
                                      {ar.common.retry}
                                    </button>
                                  </div>
                                ) : (
                                  (clusterItems ?? []).map((ev) => {
                                    const { date } = formatIsoDateTimeCairo(ev.eventAt);
                                    return (
                                      <button
                                        key={ev.id}
                                        type="button"
                                        onClick={() => onSelectEvent(ev)}
                                        className="flex items-center gap-1.5 rounded-md bg-card border border-line/80 px-2 py-1 text-start hover:border-primary/50"
                                      >
                                        <EventShapeGlyph type={ev.eventType} />
                                        <span className="min-w-0 flex-1">
                                          <span className="block text-[11px] font-medium text-ink truncate">
                                            {formatTimelineEventTitle(ev)}
                                          </span>
                                          <span className="block text-[10px] text-muted" dir="ltr">
                                            {date.slice(0, 5)}
                                          </span>
                                        </span>
                                      </button>
                                    );
                                  })
                                )}
                              </div>
                            ) : null}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Transfer Connector Strip between Specialists */}
              {laneTransfers.map((tr) => (
                <div
                  key={`${tr.fromId}-${tr.toId}`}
                  className="flex items-center gap-2 px-4 py-1.5 bg-amber-50/70 border-b border-amber-200/80 text-xs font-medium text-amber-900"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5 text-amber-700 shrink-0" aria-hidden="true" />
                  <span>
                    {ar.timeline.transfer}: {tr.fromName} ← {tr.toName}
                  </span>
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
