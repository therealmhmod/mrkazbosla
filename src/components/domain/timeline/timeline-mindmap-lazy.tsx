"use client";

import dynamic from "next/dynamic";

import { ar } from "@/lib/i18n/ar";

import type { TimelineMindMapProps } from "./timeline-mindmap";

const DynamicMindMap = dynamic(
  () => import("./timeline-mindmap").then((m) => m.TimelineMindMap),
  {
    ssr: false,
    loading: () => (
      <div className="h-[560px] flex items-center justify-center text-sm text-muted bg-subtle/40">
        {ar.errors.loading}
      </div>
    ),
  },
);

export function TimelineMindMapLazy(props: TimelineMindMapProps) {
  return <DynamicMindMap {...props} />;
}
