import { PageLoadingShell, Skeleton, SkeletonTable } from "@/components/ui/skeleton";

export default function ClientsLoading() {
  return (
    <PageLoadingShell titleWidth="w-36">
      <div className="rounded-2xl border border-line bg-card p-4 flex flex-wrap items-center gap-3">
        <Skeleton className="h-10 flex-1 min-w-[220px]" />
        <Skeleton className="h-10 w-36" />
        <Skeleton className="h-10 w-40" />
        <Skeleton className="h-10 w-28" />
      </div>
      <SkeletonTable rows={10} cols={6} />
    </PageLoadingShell>
  );
}
