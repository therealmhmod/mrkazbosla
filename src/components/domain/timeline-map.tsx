"use client";

import { Background, Controls, ReactFlow, type Edge, type Node } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useMemo } from "react";

import { ar } from "@/lib/i18n/ar";

export type TimelineBranchData = {
  specialistId: string;
  name: string;
  specialty: string;
  color: string;
  status: "ongoing" | "ended";
  sessionsCount: number;
  firstLabel: string;
  lastLabel: string;
  events: Array<{ id: string; type: string; label: string; dateLabel: string; at: string }>;
};

export type TimelineMapProps = {
  clientName: string;
  registeredLabel: string;
  branches: TimelineBranchData[];
  transfers: Array<{ fromId: string; toId: string }>;
};

const EVENT_COLORS: Record<string, string> = {
  attended: "#15803D",
  no_show: "#B91C1C",
  cancelled: "#78716C",
  scheduled: "#1D4ED8",
  rescheduled: "#78716C",
  assessment: "#B45309",
  payment: "#9A7208",
  refund: "#B91C1C",
  followup: "#1D4ED8",
  registration: "#78716C",
};

type FlowNode = Node & { data: Record<string, unknown> };

function eventNode(id: string, x: number, y: number, color: string, label: string, dateLabel: string): FlowNode {
  return {
    id,
    position: { x, y },
    type: "default",
    data: {
      label: (
        <div className="flex flex-col items-center gap-0.5 w-24 text-center">
          <span
            className="block w-3.5 h-3.5 rounded-full border-2 border-white shadow"
            style={{ background: color }}
          />
          <span className="text-[10px] leading-tight text-ink truncate max-w-24" title={label}>
            {label}
          </span>
          <span className="text-[9px] leading-tight text-muted" dir="ltr">
            {dateLabel}
          </span>
        </div>
      ),
    },
    style: { background: "transparent", border: "none", width: 96 },
  } as FlowNode;
}

export function TimelineMap({ clientName, registeredLabel, branches, transfers }: TimelineMapProps) {
  const { nodes, edges } = useMemo(() => {
    const allTimes = branches.flatMap((b) => b.events.map((e) => new Date(e.at).getTime()));
    const min = allTimes.length ? Math.min(...allTimes) : 0;
    const max = allTimes.length ? Math.max(...allTimes) : 0;
    const span = Math.max(max - min, 1);
    const xFor = (iso: string) => 40 + ((new Date(iso).getTime() - min) / span) * 460;

    const nodes: FlowNode[] = [];
    const edges: Edge[] = [];

    nodes.push({
      id: "root",
      position: { x: 600, y: 300 },
      type: "default",
      data: {
        label: (
          <div className="rounded-2xl px-4 py-3 text-center text-white shadow" style={{ background: "linear-gradient(135deg,#A67C0A,#B45309)" }}>
            <p className="text-sm font-bold">{clientName}</p>
            <p className="text-[10px] opacity-90">
              {ar.profile.registeredSince} <span dir="ltr">{registeredLabel}</span>
            </p>
          </div>
        ),
      },
      style: { background: "transparent", border: "none", width: 170 },
    } as FlowNode);

    branches.forEach((branch, i) => {
      const y = 60 + i * 170;
      const branchId = `branch-${branch.specialistId}`;
      nodes.push({
        id: branchId,
        position: { x: 520, y },
        type: "default",
        data: {
          label: (
            <div className="rounded-xl bg-card px-3 py-2 shadow-sm" style={{ border: `1.5px solid ${branch.color}80` }}>
              <p className="text-xs font-bold text-ink">{branch.name}</p>
              <p className="text-[10px] text-muted">{branch.specialty}</p>
              <p className="text-[10px] text-muted" dir="ltr">
                {branch.firstLabel} – {branch.lastLabel}
              </p>
              <p className="text-[10px] text-muted">
                {branch.sessionsCount} {ar.profile.sessionsCount} ·{" "}
                {branch.status === "ongoing" ? ar.timeline.ongoing : ar.timeline.ended}
              </p>
            </div>
          ),
        },
        style: { background: "transparent", border: "none", width: 170 },
      } as FlowNode);
      edges.push({
        id: `root-${branchId}`,
        source: "root",
        target: branchId,
        style: { stroke: branch.color, strokeWidth: 2, opacity: 0.6 },
      });

      branch.events.forEach((event, j) => {
        const eventId = `ev-${branch.specialistId}-${event.id}`;
        const color = EVENT_COLORS[event.type] ?? "#78716C";
        nodes.push(eventNode(eventId, xFor(event.at), y - 44 + (j % 2 === 0 ? 86 : 0), color, event.label, event.dateLabel));
        edges.push({
          id: `${branchId}-${eventId}`,
          source: branchId,
          target: eventId,
          style: { stroke: branch.color, strokeWidth: 1.4, opacity: 0.45 },
        });
      });
    });

    for (const transfer of transfers) {
      const fromIndex = branches.findIndex((b) => b.specialistId === transfer.fromId);
      const toIndex = branches.findIndex((b) => b.specialistId === transfer.toId);
      if (fromIndex < 0 || toIndex < 0) continue;
      edges.push({
        id: `transfer-${transfer.fromId}-${transfer.toId}`,
        source: `branch-${transfer.fromId}`,
        target: `branch-${transfer.toId}`,
        label: ar.timeline.transfer,
        labelStyle: { fill: "#92400E", fontWeight: 700, fontSize: 12 },
        labelBgStyle: { fill: "#FFFBEB", stroke: "#D97706" },
        style: { stroke: "#D97706", strokeWidth: 2.5 },
        animated: true,
      });
    }

    return { nodes, edges };
  }, [branches, clientName, registeredLabel, transfers]);

  return (
    <div className="h-[620px] w-full rounded-b-xl bg-subtle/50" dir="ltr">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        fitView
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        proOptions={{ hideAttribution: true }}
      >
        <Background />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  );
}
