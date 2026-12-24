import type { ReactNode } from "react";

import { SlowWaitNotice } from "@/components/domain/slow-wait-notice";
import { ar } from "@/lib/i18n/ar";
import { cn } from "@/lib/utils";

/** Base static skeleton block — never renders real user data. */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn("rounded-lg bousla-skeleton", className)} />;
}

export function SkeletonText({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <div aria-hidden="true" className={cn("flex flex-col gap-2", className)}>
      {Array.from({ length: lines }).map((_, idx) => (
        <Skeleton
          key={idx}
          className={cn("h-3.5", idx === lines - 1 ? "w-2/3" : "w-full")}
        />
      ))}
    </div>
  );
}

export function SkeletonKpiCard() {
  return (
    <div className="rounded-2xl border border-line bg-card p-5 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-8 w-8 rounded-lg" />
      </div>
      <Skeleton className="h-8 w-24" />
      <Skeleton className="h-3.5 w-36" />
    </div>
  );
}

export function SkeletonTable({ rows = 6, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="rounded-2xl border border-line bg-card overflow-hidden">
      <div className="border-b border-line bg-subtle px-4 py-3 grid gap-4" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {Array.from({ length: cols }).map((_, idx) => (
          <Skeleton key={idx} className="h-3.5 w-20" />
        ))}
      </div>
      <div className="divide-y divide-line">
        {Array.from({ length: rows }).map((_, r) => (
          <div
            key={r}
            className="px-4 py-3.5 grid gap-4 items-center"
            style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: cols }).map((__, c) => (
              <Skeleton key={c} className={cn("h-4", c === 0 ? "w-3/4" : "w-2/3")} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function SkeletonCalendarGrid() {
  return (
    <div className="rounded-2xl border border-line bg-card p-4 flex flex-col gap-4">
      <div className="grid grid-cols-6 gap-3">
        {Array.from({ length: 6 }).map((_, idx) => (
          <Skeleton key={idx} className="h-10 w-full rounded-xl" />
        ))}
      </div>
      <div className="grid grid-cols-6 gap-3 h-[420px]">
        {Array.from({ length: 6 }).map((_, col) => (
          <div key={col} className="flex flex-col gap-3 pt-2">
            <Skeleton className="h-16 w-full rounded-lg" />
            {col % 2 === 0 ? <Skeleton className="h-20 w-full rounded-lg mt-6" /> : null}
            <Skeleton className="h-14 w-full rounded-lg mt-4" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function SkeletonTimelineLanes() {
  return (
    <div className="rounded-2xl border border-line bg-card p-5 flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-9 w-56 rounded-lg" />
        <Skeleton className="h-9 w-40 rounded-lg" />
      </div>
      {Array.from({ length: 3 }).map((_, idx) => (
        <div key={idx} className="flex items-center gap-4 py-3 border-t border-line">
          <Skeleton className="h-10 w-36 shrink-0 rounded-lg" />
          <div className="flex-1 flex items-center gap-3 overflow-hidden">
            <Skeleton className="h-12 w-28 shrink-0 rounded-lg" />
            <Skeleton className="h-12 w-28 shrink-0 rounded-lg" />
            <Skeleton className="h-12 w-28 shrink-0 rounded-lg" />
            <Skeleton className="h-12 w-28 shrink-0 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function PageLoadingShell({
  titleWidth = "w-44",
  children,
}: {
  titleWidth?: string;
  children: ReactNode;
}) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={ar.loading.loading}
      data-testid="page-skeleton"
      className="flex flex-col gap-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-2">
          <Skeleton className={cn("h-7", titleWidth)} />
          <Skeleton className="h-4 w-56" />
        </div>
        <SlowWaitNotice />
      </div>
      {children}
    </div>
  );
}
