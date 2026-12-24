import { PageLoadingShell, Skeleton, SkeletonTable, SkeletonText } from "@/components/ui/skeleton";

export default function ClientProfileLoading() {
  return (
    <PageLoadingShell titleWidth="w-48">
      <div className="rounded-2xl border border-line bg-card p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Skeleton className="w-14 h-14 rounded-full shrink-0" />
          <div className="flex flex-col gap-2">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-4 w-36" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-10 w-24" />
          <Skeleton className="h-10 w-24" />
          <Skeleton className="h-10 w-28" />
        </div>
      </div>
      <div className="flex items-center gap-2 border-b border-line pb-2">
        {Array.from({ length: 6 }).map((_, idx) => (
          <Skeleton key={idx} className="h-9 w-20" />
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-line bg-card p-5 lg:col-span-2">
          <SkeletonText lines={5} />
        </div>
        <div className="rounded-2xl border border-line bg-card p-5">
          <SkeletonText lines={4} />
        </div>
      </div>
      <SkeletonTable rows={4} cols={5} />
    </PageLoadingShell>
  );
}
