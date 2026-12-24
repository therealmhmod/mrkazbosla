import { ChevronLeft } from "lucide-react";
import Link from "next/link";

import { Avatar } from "@/components/domain/avatar";
import { Phone } from "@/components/domain/format";
import { LifecycleRowActions } from "@/components/domain/lifecycle-action-dialog";
import { LifecycleTabs } from "@/components/domain/lifecycle-tabs";
import { NewSpecialistButton } from "@/components/domain/specialist-new-dialog";
import { StatusChip } from "@/components/ui/badge";
import { Card, PageHead } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { getDb } from "@/db";
import { listSpecialists } from "@/db/queries/catalog";
import { getSpecialistLifecycleCounts, parseLifecycleView } from "@/db/queries/lifecycle";
import { ar } from "@/lib/i18n/ar";

export const dynamic = "force-dynamic";

export default async function SpecialistsPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  const params = await searchParams;
  const view = parseLifecycleView(params.view);
  const db = getDb();
  const [specialists, counts] = await Promise.all([
    listSpecialists(db, view),
    getSpecialistLifecycleCounts(db),
  ]);
  const activeCount = specialists.filter((s) => s.active).length;
  const inactiveCount = specialists.length - activeCount;

  return (
    <>
      <PageHead
        title={ar.specialists.title}
        subtitle={`${activeCount} ${ar.statusLabels.active} · ${inactiveCount} ${ar.statusLabels.inactive}`}
        actions={<NewSpecialistButton />}
      />
      <div className="mb-4">
        <LifecycleTabs basePath="/specialists" currentView={view} counts={counts} />
      </div>
      <Card className="overflow-hidden">
        {specialists.length === 0 ? (
          <EmptyState
            title={
              view === "archived"
                ? ar.lifecycle.tabs.archived
                : view === "trash"
                  ? ar.lifecycle.tabs.trash
                  : ar.specialists.title
            }
            text={
              view === "archived"
                ? ar.lifecycle.emptyArchived
                : view === "trash"
                  ? ar.lifecycle.emptyTrash
                  : ar.specialists.emptyText
            }
          />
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
                        {s.deletedAt ? (
                          <span className="rounded-md bg-red-100 px-1.5 py-0.5 text-xs font-medium text-red-700">
                            {ar.lifecycle.badges.trashed}
                          </span>
                        ) : s.archivedAt ? (
                          <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-800">
                            {ar.lifecycle.badges.archived}
                          </span>
                        ) : null}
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
                      <div className="flex items-center justify-end gap-1">
                        <LifecycleRowActions
                          entityKind="specialist"
                          entityId={s.id}
                          entityName={s.name}
                          state={s.deletedAt ? "trash" : s.archivedAt ? "archived" : "active"}
                        />
                        <Link
                          href={`/specialists/${s.id}`}
                          aria-label={s.name}
                          className="inline-flex w-9 h-9 items-center justify-center rounded-lg hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                        >
                          <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                        </Link>
                      </div>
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
