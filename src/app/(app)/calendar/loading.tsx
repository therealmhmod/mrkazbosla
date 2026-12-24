import { PageLoadingShell, Skeleton, SkeletonCalendarGrid } from "@/components/ui/skeleton";

export default function CalendarLoading() {
  return (
    <PageLoadingShell titleWidth="w-40">
      <div className="rounded-2xl border border-line bg-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Skeleton className="h-9 w-20" />
          <Skeleton className="h-9 w-20" />
          <Skeleton className="h-9 w-36" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-9 w-28" />
        </div>
      </div>
      <SkeletonCalendarGrid />
    </PageLoadingShell>
  );
}
