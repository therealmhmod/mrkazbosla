import { Compass } from "lucide-react";
import type { ReactNode } from "react";

export function EmptyState({
  title,
  text,
  action,
  icon,
}: {
  title: string;
  text: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center gap-3 px-6 py-12">
      <span className="inline-flex w-14 h-14 items-center justify-center rounded-2xl bg-primary-50 text-primary">
        {icon ?? <Compass className="w-7 h-7" aria-hidden="true" />}
      </span>
      <h2 className="text-base font-semibold text-ink">{title}</h2>
      <p className="text-sm text-muted max-w-sm leading-relaxed text-pretty">{text}</p>
      {action}
    </div>
  );
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-3 p-5" aria-busy="true" aria-label="جارٍ التحميل">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-stone-200/80 animate-pulse" />
          <div className="flex-1 flex flex-col gap-2">
            <div className="h-3 w-1/2 rounded bg-stone-200/80 animate-pulse" />
            <div className="h-3 w-1/3 rounded bg-stone-200/80 animate-pulse" />
          </div>
          <div className="h-6 w-16 rounded-full bg-stone-200/80 animate-pulse" />
        </div>
      ))}
    </div>
  );
}
