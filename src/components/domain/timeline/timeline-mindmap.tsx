"use client";

import dagre from "@dagrejs/dagre";
import { Background, Controls, Handle, Position, ReactFlow, type Edge, type Node, type NodeProps } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { memo, useCallback, useMemo, useState } from "react";

import { ar } from "@/lib/i18n/ar";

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

type RootNodeData = { clientName: string; registrationDate: string };
type LaneNodeData = { name: string; specialty: string; color: string; status: string; countLabel: string };
type ClusterNodeData = {
  monthLabel: string;
  countLabel: string;
  expanded: boolean;
  loading: boolean;
  onToggle: () => void;
};
type EventNodeData = {
  event: TimelineEventItem;
  title: string;
  dateLabel: string;
  onSelect: () => void;
};

const RootNode = memo(function RootNode({ data }: NodeProps<Node<RootNodeData>>) {
  return (
    <div
      dir="rtl"
      data-testid="mindmap-node"
      className="rounded-xl px-4 py-3 text-center text-white bg-primary-gradient w-[190px]"
    >
      <Handle type="source" position={Position.Left} className="opacity-0" />
      <p className="text-sm font-bold truncate">{data.clientName}</p>
      <p className="text-[11px] opacity-90 mt-0.5">
        {ar.profile.registeredSince} <span dir="ltr">{data.registrationDate}</span>
      </p>
    </div>
  );
});

const LaneNode = memo(function LaneNode({ data }: NodeProps<Node<LaneNodeData>>) {
  return (
    <div
      dir="rtl"
      data-testid="mindmap-node"
      className="rounded-xl bg-card px-3 py-2.5 border w-[190px]"
      style={{ borderColor: `${data.color}88` }}
    >
      <Handle type="target" position={Position.Right} className="opacity-0" />
      <Handle type="source" position={Position.Left} className="opacity-0" />
      <div className="flex items-center gap-1.5">
        <span className="w-2 h-2 rounded-full shrink-0" style={{ background: data.color }} />
        <p className="text-xs font-bold text-ink truncate">{data.name}</p>
      </div>
      <p className="text-[11px] text-muted truncate mt-0.5">{data.specialty}</p>
      <p className="text-[10px] text-muted mt-1">
        {data.countLabel} · {data.status}
      </p>
    </div>
  );
});

const ClusterNode = memo(function ClusterNode({ data }: NodeProps<Node<ClusterNodeData>>) {
  return (
    <button
      type="button"
      dir="rtl"
      data-testid="mindmap-node"
      onClick={data.onToggle}
      className="rounded-lg bg-card border border-primary/40 hover:border-primary px-3 py-2 text-start w-[160px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
    >
      <Handle type="target" position={Position.Right} className="opacity-0" />
      <Handle type="source" position={Position.Left} className="opacity-0" />
      <p className="text-xs font-semibold text-ink truncate">{data.monthLabel}</p>
      <p className="text-[11px] text-primary-700 mt-0.5">
        {data.loading ? ar.timeline.loadingEvents : data.countLabel}
      </p>
    </button>
  );
});

const EventNode = memo(function EventNode({ data }: NodeProps<Node<EventNodeData>>) {
  return (
    <button
      type="button"
      dir="rtl"
      data-testid="mindmap-node"
      onClick={data.onSelect}
      className="rounded-lg bg-card border border-line hover:border-primary/60 px-2.5 py-1.5 flex items-center gap-2 text-start w-[175px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
    >
      <Handle type="target" position={Position.Right} className="opacity-0" />
      <EventShapeGlyph type={data.event.eventType} />
      <span className="min-w-0 flex-1">
        <span className="block text-[11px] font-medium text-ink truncate">{data.title}</span>
        <span className="block text-[10px] text-muted" dir="ltr">
          {data.dateLabel}
        </span>
      </span>
    </button>
  );
});

// Declared outside component so React Flow never remounts nodes.
const NODE_TYPES = {
  rootNode: RootNode,
  laneNode: LaneNode,
  clusterNode: ClusterNode,
  eventNode: EventNode,
} as const;

const EDGE_TYPES = {} as const;

const NODE_DIMS: Record<string, { width: number; height: number }> = {
  rootNode: { width: 190, height: 68 },
  laneNode: { width: 190, height: 74 },
  clusterNode: { width: 160, height: 54 },
  eventNode: { width: 175, height: 48 },
};

export type TimelineMindMapProps = {
  clientId: string;
  clientName: string;
  registrationDate: string;
  lanes: TimelineLane[];
  buckets: TimelineMonthBucket[];
  transfers: TimelineTransfer[];
  filterQuery: { from: string | null; to: string | null; types: string[] };
  onSelectEvent: (event: TimelineEventItem) => void;
};

export function TimelineMindMap({
  clientId,
  clientName,
  registrationDate,
  lanes,
  buckets,
  transfers,
  filterQuery,
  onSelectEvent,
}: TimelineMindMapProps) {
  const [expandedClusters, setExpandedClusters] = useState<Record<string, boolean>>({});
  const [loadedEvents, setLoadedEvents] = useState<Record<string, TimelineEventItem[]>>({});
  const [loadingCluster, setLoadingCluster] = useState<string | null>(null);

  const toggleCluster = useCallback(
    async (lane: TimelineLane, bucket: TimelineMonthBucket) => {
      const key = `${lane.laneKey}|${bucket.month}`;
      setExpandedClusters((prev) => ({ ...prev, [key]: !prev[key] }));
      if (loadedEvents[key]) return;
      if (bucket.count <= 3 && bucket.previewEvents.length > 0) {
        setLoadedEvents((prev) => ({ ...prev, [key]: bucket.previewEvents }));
        return;
      }
      setLoadingCluster(key);
      try {
        const params = new URLSearchParams({ month: bucket.month, order: "asc", limit: "25" });
        if (lane.isGeneral) params.set("general", "1");
        else if (lane.specialistId) params.set("specialistId", lane.specialistId);
        if (filterQuery.from) params.set("from", filterQuery.from);
        if (filterQuery.to) params.set("to", filterQuery.to);
        if (filterQuery.types.length > 0) params.set("types", filterQuery.types.join(","));

        const res = await fetch(`/api/clients/${clientId}/timeline/events?${params.toString()}`);
        if (res.ok) {
          const data = (await res.json()) as { events: TimelineEventItem[] };
          setLoadedEvents((prev) => ({ ...prev, [key]: data.events ?? [] }));
        }
      } finally {
        setLoadingCluster(null);
      }
    },
    [clientId, filterQuery, loadedEvents],
  );

  const { nodes, edges } = useMemo(() => {
    const g = new dagre.graphlib.Graph();
    g.setDefaultEdgeLabel(() => ({}));
    g.setGraph({ rankdir: "RL", nodesep: 28, ranksep: 64, marginx: 24, marginy: 24 });

    const rawNodes: Node[] = [];
    const rawEdges: Edge[] = [];

    const addNode = (node: Node) => {
      const dim = NODE_DIMS[node.type ?? "clusterNode"] ?? { width: 170, height: 56 };
      g.setNode(node.id, { width: dim.width, height: dim.height });
      rawNodes.push(node);
    };
    const addEdge = (edge: Edge) => {
      g.setEdge(edge.source, edge.target);
      rawEdges.push(edge);
    };

    addNode({
      id: "root",
      type: "rootNode",
      position: { x: 0, y: 0 },
      data: { clientName, registrationDate } satisfies RootNodeData,
    });

    for (const lane of lanes) {
      const laneId = `lane-${lane.laneKey}`;
      addNode({
        id: laneId,
        type: "laneNode",
        position: { x: 0, y: 0 },
        data: {
          name: lane.name,
          specialty: lane.specialty,
          color: lane.color,
          status: lane.isGeneral
            ? ar.timeline.generalLane
            : lane.status === "ongoing"
              ? ar.timeline.ongoing
              : ar.timeline.ended,
          countLabel: `${lane.isGeneral ? lane.totalEvents : lane.sessionsCount} ${lane.isGeneral ? ar.timeline.clusterEvents : ar.timeline.clusterSessions}`,
        } satisfies LaneNodeData,
      });
      addEdge({
        id: `root-${laneId}`,
        source: "root",
        target: laneId,
        style: { stroke: lane.color, strokeWidth: 2, opacity: 0.7 },
      });

      const laneBuckets = buckets.filter((b) => b.laneKey === lane.laneKey);
      for (const bucket of laneBuckets) {
        const key = `${lane.laneKey}|${bucket.month}`;
        const clusterId = `cluster-${key}`;
        const isExpanded = Boolean(expandedClusters[key]);
        addNode({
          id: clusterId,
          type: "clusterNode",
          position: { x: 0, y: 0 },
          data: {
            monthLabel: formatCairoMonthLabel(bucket.month),
            countLabel: `${bucket.count} ${bucket.attendedCount === bucket.count ? ar.timeline.clusterSessions : ar.timeline.clusterEvents}`,
            expanded: isExpanded,
            loading: loadingCluster === key,
            onToggle: () => void toggleCluster(lane, bucket),
          } satisfies ClusterNodeData,
        });
        addEdge({
          id: `${laneId}-${clusterId}`,
          source: laneId,
          target: clusterId,
          style: { stroke: lane.color, strokeWidth: 1.5, opacity: 0.5 },
        });

        if (isExpanded) {
          const items = loadedEvents[key] ?? bucket.previewEvents;
          for (const ev of items) {
            const evId = `ev-${clusterId}-${ev.id}`;
            const { date } = formatIsoDateTimeCairo(ev.eventAt);
            addNode({
              id: evId,
              type: "eventNode",
              position: { x: 0, y: 0 },
              data: {
                event: ev,
                title: formatTimelineEventTitle(ev),
                dateLabel: date,
                onSelect: () => onSelectEvent(ev),
              } satisfies EventNodeData,
            });
            addEdge({
              id: `${clusterId}-${evId}`,
              source: clusterId,
              target: evId,
              style: { stroke: "#A8A29E", strokeWidth: 1.2 },
            });
          }
        }
      }
    }

    for (const tr of transfers) {
      const fromId = `lane-${tr.fromId}`;
      const toId = `lane-${tr.toId}`;
      if (g.hasNode(fromId) && g.hasNode(toId)) {
        rawEdges.push({
          id: `transfer-${tr.fromId}-${tr.toId}`,
          source: fromId,
          target: toId,
          label: ar.timeline.transfer,
          labelStyle: { fill: "#92400E", fontWeight: 700, fontSize: 11 },
          labelBgStyle: { fill: "#FFFBEB", stroke: "#D97706" },
          style: { stroke: "#D97706", strokeWidth: 2, strokeDasharray: "6 3" },
        });
      }
    }

    dagre.layout(g);

    const laidOutNodes = rawNodes.map((n) => {
      const pos = g.node(n.id);
      const dim = NODE_DIMS[n.type ?? "clusterNode"] ?? { width: 170, height: 56 };
      return {
        ...n,
        position: { x: pos.x - dim.width / 2, y: pos.y - dim.height / 2 },
      };
    });

    return { nodes: laidOutNodes, edges: rawEdges };
  }, [
    buckets,
    clientName,
    expandedClusters,
    lanes,
    loadedEvents,
    loadingCluster,
    onSelectEvent,
    registrationDate,
    toggleCluster,
    transfers,
  ]);

  return (
    <div className="h-[560px] w-full bg-subtle/40" dir="ltr" data-testid="timeline-mindmap">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        edgeTypes={EDGE_TYPES}
        fitView
        fitViewOptions={{ padding: 0.18 }}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        proOptions={{ hideAttribution: true }}
      >
        <Background gap={20} color="#E7E5E4" />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  );
}
