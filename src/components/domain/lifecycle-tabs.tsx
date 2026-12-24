import Link from "next/link";

import { Num } from "@/components/domain/format";
import type { LifecycleCounts } from "@/db/queries/lifecycle";
import { ar } from "@/lib/i18n/ar";
import { cn } from "@/lib/utils";
import type { LifecycleView } from "@/lib/validators/lifecycle";

export function LifecycleTabs({
  basePath,
  currentView,
  counts,
  extraParams,
}: {
  basePath: string;
  currentView: LifecycleView;
  counts: LifecycleCounts;
  extraParams?: Record<string, string | undefined>;
}) {
  const tabs: Array<{ key: "active" | "archived" | "trash"; label: string; count: number }> = [
    { key: "active", label: ar.lifecycle.tabs.active, count: counts.active },
    { key: "archived", label: ar.lifecycle.tabs.archived, count: counts.archived },
    { key: "trash", label: ar.lifecycle.tabs.trash, count: counts.trash },
  ];

  function hrefFor(view: "active" | "archived" | "trash"): string {
    const sp = new URLSearchParams();
    if (extraParams) {
      for (const [k, v] of Object.entries(extraParams)) {
        if (v) sp.set(k, v);
      }
    }
    if (view !== "active") sp.set("view", view);
    const qs = sp.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  }

  return (
    <div
      role="tablist"
      aria-label={ar.common.status}
      className="inline-flex max-w-full overflow-x-auto items-center rounded-xl bg-subtle p-1 border border-line gap-1"
    >
      {tabs.map((tab) => {
        const active = currentView === tab.key;
        return (
          <Link
            key={tab.key}
            href={hrefFor(tab.key)}
            role="tab"
            aria-selected={active}
            data-testid={`lifecycle-tab-${tab.key}`}
            className={cn(
              "inline-flex items-center gap-2 h-9 px-3 rounded-lg text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
              active
                ? "bg-card text-ink shadow-sm"
                : "text-muted hover:text-ink",
            )}
          >
            <span>{tab.label}</span>
            <span
              className={cn(
                "inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full text-xs font-semibold",
                active
                  ? tab.key === "trash"
                    ? "bg-red-100 text-red-700"
                    : tab.key === "archived"
                      ? "bg-amber-100 text-amber-800"
                      : "bg-primary-50 text-primary-700"
                  : "bg-line/60 text-muted",
              )}
            >
              <Num value={tab.count} />
            </span>
          </Link>
        );
      })}
    </div>
  );
}
