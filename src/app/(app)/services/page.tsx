import { FileText } from "lucide-react";

import { Money, Num } from "@/components/domain/format";
import { LifecycleRowActions } from "@/components/domain/lifecycle-action-dialog";
import { LifecycleTabs } from "@/components/domain/lifecycle-tabs";
import { ServiceActiveToggle } from "@/components/domain/service-row-actions";
import { ServiceFormDialog } from "@/components/domain/service-form-dialog";
import { Card, PageHead } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { getDb } from "@/db";
import { listServices } from "@/db/queries/catalog";
import { getServiceLifecycleCounts, parseLifecycleView } from "@/db/queries/lifecycle";
import { ar } from "@/lib/i18n/ar";
import { parseToPiasters } from "@/lib/money";

export const dynamic = "force-dynamic";

export default async function ServicesPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  const params = await searchParams;
  const view = parseLifecycleView(params.view);
  const db = getDb();
  const [services, counts] = await Promise.all([
    listServices(db, view),
    getServiceLifecycleCounts(db),
  ]);

  return (
    <>
      <PageHead
        title={ar.services.title}
        subtitle={`${services.length} ${ar.services.count}`}
        actions={<ServiceFormDialog />}
      />
      <div className="mb-4">
        <LifecycleTabs basePath="/services" currentView={view} counts={counts} />
      </div>
      <Card className="overflow-hidden">
        {services.length === 0 ? (
          <EmptyState
            title={
              view === "archived"
                ? ar.lifecycle.tabs.archived
                : view === "trash"
                  ? ar.lifecycle.tabs.trash
                  : ar.services.title
            }
            text={
              view === "archived"
                ? ar.lifecycle.emptyArchived
                : view === "trash"
                  ? ar.lifecycle.emptyTrash
                  : ar.services.emptyText
            }
            action={view === "active" ? <ServiceFormDialog /> : undefined}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-start text-xs font-medium text-muted border-b border-line bg-subtle/60">
                  <th scope="col" className="px-4 py-3 font-medium whitespace-nowrap text-start">
                    {ar.services.serviceName}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium whitespace-nowrap text-start">
                    {ar.services.category}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium whitespace-nowrap text-start">
                    {ar.services.price}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium whitespace-nowrap text-start">
                    {ar.services.duration}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium whitespace-nowrap text-start">
                    {ar.services.isAssessment}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium whitespace-nowrap text-start">
                    {ar.services.active}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium whitespace-nowrap">
                    <span className="sr-only">{ar.common.actions}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {services.map((service) => (
                  <tr
                    key={service.id}
                    className={`border-b border-line last:border-0 hover:bg-subtle/60 ${service.active ? "" : "text-muted"}`}
                  >
                    <td className="px-4 py-3 align-middle font-medium text-ink">
                      <span className="inline-flex items-center gap-2">
                        {service.name}
                        {service.deletedAt ? (
                          <span className="rounded-md bg-red-100 px-1.5 py-0.5 text-xs font-medium text-red-700">
                            {ar.lifecycle.badges.trashed}
                          </span>
                        ) : service.archivedAt ? (
                          <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-800">
                            {ar.lifecycle.badges.archived}
                          </span>
                        ) : null}
                      </span>
                    </td>
                    <td className="px-4 py-3 align-middle">
                      <span className="rounded-md bg-subtle border border-line px-2 py-0.5 text-xs">
                        {service.category}
                      </span>
                    </td>
                    <td className="px-4 py-3 align-middle font-semibold">
                      <Money piasters={parseToPiasters(service.price)} />
                    </td>
                    <td className="px-4 py-3 align-middle">
                      <Num value={service.durationMinutes} /> {ar.services.minutes}
                    </td>
                    <td className="px-4 py-3 align-middle">
                      {service.isAssessment ? (
                        <span className="inline-flex items-center gap-1 text-accent-700 text-xs font-medium">
                          <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                          {ar.services.assessmentBadge}
                        </span>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 align-middle">
                      {view === "active" ? (
                        <ServiceActiveToggle id={service.id} name={service.name} active={service.active} />
                      ) : (
                        <span className="text-xs text-muted">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 align-middle">
                      <div className="flex items-center justify-end gap-1">
                        {view === "active" ? (
                          <ServiceFormDialog
                            initial={{
                              id: service.id,
                              name: service.name,
                              category: service.category,
                              price: service.price,
                              durationMinutes: service.durationMinutes,
                              isAssessment: service.isAssessment,
                              active: service.active,
                            }}
                          />
                        ) : null}
                        <LifecycleRowActions
                          entityKind="service"
                          entityId={service.id}
                          entityName={service.name}
                          state={service.deletedAt ? "trash" : service.archivedAt ? "archived" : "active"}
                        />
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
