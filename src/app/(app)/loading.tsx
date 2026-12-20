import { TableSkeleton } from "@/components/ui/empty-state";
import { ar } from "@/lib/i18n/ar";

export default function Loading() {
  return (
    <div aria-busy="true" aria-label={ar.errors.loading}>
      <div className="flex flex-col gap-3 mb-6">
        <div className="h-8 w-48 rounded bg-stone-200/80 animate-pulse" />
        <div className="h-4 w-64 rounded bg-stone-200/80 animate-pulse" />
      </div>
      <div className="rounded-xl border border-line bg-card">
        <TableSkeleton rows={5} />
      </div>
    </div>
  );
}
