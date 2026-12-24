import { PageLoadingShell, Skeleton, SkeletonKpiCard, SkeletonTable } from "@/components/ui/skeleton";

export default function SpecialistProfileLoading() {
  return (
    <PageLoadingShell titleWidth="w-48">
      <div className="flex items-center gap-2 border-b border-line pb-2">
        {Array.from({ length: 4 }).map((_, idx) => (
          <Skeleton key={idx} className="h-9 w-28" />
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <SkeletonKpiCard />
        <SkeletonKpiCard />
        <SkeletonKpiCard />
      </div>
      <SkeletonTable rows={6} cols={5} />
    </PageLoadingShell>
  );
}
