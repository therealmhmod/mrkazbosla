import { Card, PageHead } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ar } from "@/lib/i18n/ar";

/** Stage-0 placeholder for sections built in later stages. */
export function SectionStub({ title }: { title: string }) {
  return (
    <>
      <PageHead title={title} />
      <Card>
        <EmptyState title={ar.common.comingSoonTitle} text={ar.common.comingSoonText} />
      </Card>
    </>
  );
}
