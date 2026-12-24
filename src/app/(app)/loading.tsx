import { PageLoadingShell, Skeleton, SkeletonKpiCard, SkeletonTable } from "@/components/ui/skeleton";

export default function DashboardLoading() {
  return (
    <PageLoadingShell titleWidth="w-52">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SkeletonKpiCard />
        <SkeletonKpiCard />
        <SkeletonKpiCard />
        <SkeletonKpiCard />
      </div>
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <SkeletonTable rows={6} cols={5} />
        <div className="rounded-2xl border border-line bg-card p-5 flex flex-col gap-3">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      </div>
    </PageLoadingShell>
  );
}
