import { PageLoadingShell, SkeletonTable } from "@/components/ui/skeleton";

export default function ServicesLoading() {
  return (
    <PageLoadingShell titleWidth="w-36">
      <SkeletonTable rows={8} cols={5} />
    </PageLoadingShell>
  );
}
