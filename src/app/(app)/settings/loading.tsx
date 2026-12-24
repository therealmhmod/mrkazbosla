import { PageLoadingShell, Skeleton, SkeletonText } from "@/components/ui/skeleton";

export default function SettingsLoading() {
  return (
    <PageLoadingShell titleWidth="w-40">
      <div className="rounded-2xl border border-line bg-card p-6 max-w-2xl flex flex-col gap-5">
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-11 w-40" />
        <SkeletonText lines={4} />
        <Skeleton className="h-11 w-32" />
      </div>
    </PageLoadingShell>
  );
}
