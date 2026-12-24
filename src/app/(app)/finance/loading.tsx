import { PageLoadingShell, Skeleton, SkeletonKpiCard, SkeletonTable } from "@/components/ui/skeleton";

export default function FinanceLoading() {
  return (
    <PageLoadingShell titleWidth="w-36">
      <div className="flex items-center gap-2 border-b border-line pb-2">
        {Array.from({ length: 5 }).map((_, idx) => (
          <Skeleton key={idx} className="h-9 w-24" />
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SkeletonKpiCard />
        <SkeletonKpiCard />
        <SkeletonKpiCard />
        <SkeletonKpiCard />
      </div>
      <SkeletonTable rows={6} cols={5} />
    </PageLoadingShell>
  );
}
