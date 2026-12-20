import { ChevronLeft } from "lucide-react";
import Link from "next/link";

import { Avatar } from "@/components/domain/avatar";
import { Phone } from "@/components/domain/format";
import { NewSpecialistButton } from "@/components/domain/specialist-new-dialog";
import { StatusChip } from "@/components/ui/badge";
import { Card, PageHead } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { getDb } from "@/db";
import { listSpecialists } from "@/db/queries/catalog";
import { ar } from "@/lib/i18n/ar";

export const dynamic = "force-dynamic";

export default async function SpecialistsPage() {
  const db = getDb();
  const specialists = await listSpecialists(db);
  const activeCount = specialists.filter((s) => s.active).length;
  const inactiveCount = specialists.length - activeCount;

  return (
    <>
      <PageHead
        title={ar.specialists.title}
        subtitle={`${activeCount} ${ar.statusLabels.active} · ${inactiveCount} ${ar.statusLabels.inactive}`}
        actions={<NewSpecialistButton />}
      />
      <Card className="overflow-hidden">
        {specialists.length === 0 ? (
          <EmptyState title={ar.specialists.title} text={ar.specialists.emptyText} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-start text-xs font-medium text-muted border-b border-line bg-subtle/60">
                  <th scope="col" className="px-4 py-3 font-medium text-start">{ar.specialists.name}</th>
                  <th scope="col" className="px-4 py-3 font-medium text-start">{ar.specialists.specialty}</th>
                  <th scope="col" className="px-4 py-3 font-medium text-start">{ar.specialists.phone}</th>
                  <th scope="col" className="px-4 py-3 font-medium text-start">{ar.specialists.statusColumn}</th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    <span className="sr-only">{ar.common.actions}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {specialists.map((s) => (
                  <tr key={s.id} className="border-b border-line last:border-0 hover:bg-subtle/60">
                    <td className="px-4 py-3 align-middle">
                      <Link href={`/specialists/${s.id}`} className="flex items-center gap-3 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
                        <Avatar name={s.name} color={s.color} />
                        <span className="font-medium text-ink">{s.name}</span>
                      </Link>
                    </td>
                    <td className="px-4 py-3 align-middle text-muted">{s.specialty}</td>
                    <td className="px-4 py-3 align-middle text-muted">
                      {s.phone ? <Phone value={s.phone} /> : "—"}
                    </td>
                    <td className="px-4 py-3 align-middle">
                      <StatusChip
                        statusKey={s.active ? "active" : "paused"}
                        label={s.active ? ar.statusLabels.active : ar.statusLabels.paused}
                      />
                    </td>
                    <td className="px-4 py-3 align-middle text-muted">
                      <Link
                        href={`/specialists/${s.id}`}
                        aria-label={s.name}
                        className="inline-flex w-10 h-10 items-center justify-center rounded-lg hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                      >
                        <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
