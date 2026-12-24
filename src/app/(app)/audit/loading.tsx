import { PageLoadingShell, Skeleton, SkeletonTable } from "@/components/ui/skeleton";

export default function AuditLoading() {
  return (
    <PageLoadingShell titleWidth="w-40">
      <div className="rounded-2xl border border-line bg-card p-4 flex flex-wrap items-center gap-3">
        <Skeleton className="h-10 w-44" />
        <Skeleton className="h-10 w-44" />
      </div>
      <SkeletonTable rows={10} cols={5} />
    </PageLoadingShell>
  );
}
