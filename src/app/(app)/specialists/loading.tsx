import { PageLoadingShell, Skeleton, SkeletonText } from "@/components/ui/skeleton";

export default function SpecialistsLoading() {
  return (
    <PageLoadingShell titleWidth="w-40">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div key={idx} className="rounded-2xl border border-line bg-card p-5 flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <Skeleton className="w-11 h-11 rounded-full shrink-0" />
              <div className="flex-1 flex flex-col gap-1.5">
                <Skeleton className="h-4 w-36" />
                <Skeleton className="h-3.5 w-28" />
              </div>
            </div>
            <SkeletonText lines={2} />
          </div>
        ))}
      </div>
    </PageLoadingShell>
  );
}
