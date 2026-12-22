"use client";

import dynamic from "next/dynamic";

import { ar } from "@/lib/i18n/ar";

import type { TimelineMapProps } from "./timeline-map";

// React Flow is heavy and client-only: lazy-load it (also keeps it out of
// the SSR bundle and the initial page JS).
const TimelineMap = dynamic(
  () => import("./timeline-map").then((m) => m.TimelineMap),
  {
    ssr: false,
    loading: () => (
      <div className="h-[620px] w-full rounded-b-xl bg-subtle/50 flex items-center justify-center">
        <p className="text-sm text-muted">{ar.errors.loading}</p>
      </div>
    ),
  },
);

export function TimelineMapLazy(props: TimelineMapProps) {
  return <TimelineMap {...props} />;
}
