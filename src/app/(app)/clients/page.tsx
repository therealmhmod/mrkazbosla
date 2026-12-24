import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import Link from "next/link";

import { Avatar } from "@/components/domain/avatar";
import { Money, Num, Phone } from "@/components/domain/format";
import { LifecycleRowActions } from "@/components/domain/lifecycle-action-dialog";
import { LifecycleTabs } from "@/components/domain/lifecycle-tabs";
import { StatusChip } from "@/components/ui/badge";
import { Card, PageHead } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { InputGroup, Select } from "@/components/ui/input";
import { getDb } from "@/db";
import { getBalancesByClient, getLastVisitByClient } from "@/db/queries/billing";
import { getOngoingSpecialistsByClient, listClients } from "@/db/queries/clients";
import { listSpecialists } from "@/db/queries/catalog";
import { getClientLifecycleCounts, parseLifecycleView } from "@/db/queries/lifecycle";
import { formatDateCairo } from "@/lib/dates";
import { ar } from "@/lib/i18n/ar";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

function ageFromDob(dob: string | null): number | null {
  if (!dob) return null;
  const birth = new Date(`${dob}T12:00:00Z`);
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  const m = now.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) age -= 1;
  return age;
}

function buildHref(params: URLSearchParams, page: number): string {
  const next = new URLSearchParams(params);
  next.set("page", String(page));
  return `/clients?${next.toString()}`;
}

export default async function ClientsPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    status?: string;
    specialistId?: string;
    page?: string;
    owing?: string;
    view?: string;
    includeArchived?: string;
  }>;
}) {
  const params = await searchParams;
  const page = Math.max(1, Number(params.page ?? "1") || 1);
  const owingOnly = params.owing === "1";
  const view = parseLifecycleView(params.view);
  const includeArchived = view === "active" && params.includeArchived === "1";
  const db = getDb();

  const [{ rows, total }, specialists, counts] = await Promise.all([
    listClients(db, {
      query: params.q,
      status: params.status || undefined,
      specialistId: params.specialistId || undefined,
      owingOnly,
      view: includeArchived ? "all" : view,
      page,
      pageSize: 20,
    }),
    listSpecialists(db),
    getClientLifecycleCounts(db),
  ]);

  const [specialistsByClient, balancesByClient, lastVisitByClient] = await Promise.all([
    getOngoingSpecialistsByClient(
      db,
      rows.map((r) => r.id),
    ),
    getBalancesByClient(
      db,
      rows.map((r) => r.id),
    ),
    getLastVisitByClient(
      db,
      rows.map((r) => r.id),
    ),
  ]);
  const totalPages = Math.max(1, Math.ceil(total / 20));
  const urlParams = new URLSearchParams();
  if (params.q) urlParams.set("q", params.q);
  if (params.status) urlParams.set("status", params.status);
  if (params.specialistId) urlParams.set("specialistId", params.specialistId);
  if (owingOnly) urlParams.set("owing", "1");
  if (view !== "active") urlParams.set("view", view);
  if (includeArchived) urlParams.set("includeArchived", "1");

  return (
    <>
      <PageHead
        title={ar.clients.title}
        subtitle={`${total} ${ar.clients.registeredCount}`}
        actions={
          <Link
            href="/clients/new"
            className="inline-flex items-center h-10 px-4 rounded-lg bg-primary-gradient text-sm font-medium shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            {ar.clients.newClient}
          </Link>
        }
      />

      <div className="mb-4">
        <LifecycleTabs
          basePath="/clients"
          currentView={view}
          counts={counts}
          extraParams={{ q: params.q }}
        />
      </div>

      <Card className="overflow-hidden">
        <form method="get" className="flex flex-wrap items-center gap-3 p-4 border-b border-line">
          {view !== "active" ? <input type="hidden" name="view" value={view} /> : null}
          <InputGroup
            type="search"
            name="q"
            defaultValue={params.q ?? ""}
            aria-label={ar.clients.searchPlaceholder}
            placeholder={ar.clients.searchPlaceholder}
            containerClassName="flex-1 min-w-0 sm:min-w-60"
            startAddon={<Search className="w-4 h-4" aria-hidden="true" />}
          />
          <div className="w-40">
            <Select name="status" defaultValue={params.status ?? ""} aria-label={ar.common.status}>
              <option value="">{ar.clients.allStatuses}</option>
              <option value="new">{ar.statusLabels.new}</option>
              <option value="active">{ar.statusLabels.active}</option>
              <option value="inactive">{ar.statusLabels.inactive}</option>
            </Select>
          </div>
          <div className="w-48">
            <Select name="specialistId" defaultValue={params.specialistId ?? ""} aria-label={ar.specialists.title}>
              <option value="">{ar.clients.allSpecialists}</option>
              {specialists
                .filter((s) => s.active)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
            </Select>
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-2 h-11 px-4 rounded-lg bg-primary-gradient text-sm font-medium shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            {ar.common.search}
          </button>
          <Link
            href={owingOnly ? "/clients" : "/clients?owing=1"}
            aria-current={owingOnly ? "true" : undefined}
            className={cn(
              "inline-flex items-center gap-2 h-11 px-4 rounded-lg border text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40",
              owingOnly
                ? "border-red-300 bg-red-100 text-red-800"
                : "border-red-200 bg-red-50 text-red-700 hover:bg-red-100",
            )}
          >
            {ar.clients.owingOnly}
          </Link>
          {view === "active" ? (
            <label className="inline-flex items-center gap-2 text-sm text-muted cursor-pointer select-none">
              <input
                type="checkbox"
                name="includeArchived"
                value="1"
                defaultChecked={includeArchived}
                className="h-4 w-4 rounded border-line text-primary focus:ring-primary/40"
              />
              {ar.lifecycle.includeArchivedSearch}
            </label>
          ) : null}
          {params.q || params.status || params.specialistId || owingOnly || includeArchived ? (
            <Link
              href={view === "active" ? "/clients" : `/clients?view=${view}`}
              className="text-sm text-primary-700 hover:underline"
            >
              {ar.clients.filterClear}
            </Link>
          ) : null}
        </form>

        {rows.length === 0 ? (
          <EmptyState
            title={
              params.q || params.status
                ? ar.clients.noResultsTitle
                : view === "archived"
                  ? ar.lifecycle.tabs.archived
                  : view === "trash"
                    ? ar.lifecycle.tabs.trash
                    : ar.clients.emptyTitle
            }
            text={
              params.q || params.status
                ? ar.clients.noResultsText
                : view === "archived"
                  ? ar.lifecycle.emptyArchived
                  : view === "trash"
                    ? ar.lifecycle.emptyTrash
                    : ar.clients.emptyText
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-start text-xs font-medium text-muted border-b border-line bg-subtle/60">
                    <th scope="col" className="px-4 py-3 font-medium text-start">{ar.clients.nameColumn}</th>
                    <th scope="col" className="px-4 py-3 font-medium text-start">{ar.clients.ageColumn}</th>
                    <th scope="col" className="px-4 py-3 font-medium text-start">{ar.clients.phoneColumn}</th>
                    <th scope="col" className="hidden md:table-cell px-4 py-3 font-medium text-start">{ar.clients.specialistsColumn}</th>
                    <th scope="col" className="hidden lg:table-cell px-4 py-3 font-medium text-start">{ar.clients.balanceColumn}</th>
                    <th scope="col" className="hidden md:table-cell px-4 py-3 font-medium text-start">{ar.clients.lastVisitColumn}</th>
                    <th scope="col" className="px-4 py-3 font-medium text-start">{ar.clients.statusColumn}</th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      <span className="sr-only">{ar.common.actions}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((client) => {
                    const age = ageFromDob(client.dateOfBirth);
                    const specs = specialistsByClient.get(client.id) ?? [];
                    return (
                      <tr key={client.id} className="border-b border-line last:border-0 hover:bg-subtle/60">
                        <td className="px-4 py-3 align-middle">
                          <Link href={`/clients/${client.id}`} className="flex items-center gap-3 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
                            <Avatar name={client.fullName} />
                            <span className="font-medium text-ink">{client.fullName}</span>
                            {client.isChild ? (
                              <span className="rounded-md bg-accent-50 px-1.5 py-0.5 text-xs text-accent-700">
                                {ar.clients.childBadge}
                              </span>
                            ) : null}
                            {client.deletedAt ? (
                              <span className="rounded-md bg-red-100 px-1.5 py-0.5 text-xs font-medium text-red-700">
                                {ar.lifecycle.badges.trashed}
                              </span>
                            ) : client.archivedAt ? (
                              <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-800">
                                {ar.lifecycle.badges.archived}
                              </span>
                            ) : null}
                          </Link>
                        </td>
                        <td className="px-4 py-3 align-middle">
                          {age !== null ? <Num value={age} /> : "—"}
                        </td>
                        <td className="px-4 py-3 align-middle text-muted">
                          <Phone value={client.phone} />
                        </td>
                        <td className="hidden md:table-cell px-4 py-3 align-middle">
                          <div className="flex flex-col gap-1">
                            {specs.map((s) => (
                              <span key={s.id} className="inline-flex items-center gap-1.5 text-sm text-ink whitespace-nowrap">
                                <span className="w-2 h-2 rounded-full" style={{ background: s.color }} aria-hidden="true" />
                                {s.name}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="hidden lg:table-cell px-4 py-3 align-middle font-semibold">
                          {(() => {
                            const balance = balancesByClient.get(client.id) ?? 0;
                            return (
                              <Money
                                piasters={balance}
                                className={balance < 0 ? "text-red-700" : balance > 0 ? "text-green-700" : "text-muted"}
                              />
                            );
                          })()}
                        </td>
                        <td className="hidden md:table-cell px-4 py-3 align-middle text-muted">
                          {lastVisitByClient.get(client.id) ? (
                            <span dir="ltr">{formatDateCairo(lastVisitByClient.get(client.id) as Date)}</span>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="px-4 py-3 align-middle">
                          <StatusChip
                            statusKey={client.status}
                            label={ar.statusLabels[client.status as keyof typeof ar.statusLabels] ?? client.status}
                          />
                        </td>
                        <td className="px-4 py-3 align-middle text-muted">
                          <div className="flex items-center justify-end gap-1">
                            <LifecycleRowActions
                              entityKind="client"
                              entityId={client.id}
                              entityName={client.fullName}
                              state={
                                client.deletedAt
                                  ? "trash"
                                  : client.archivedAt
                                    ? "archived"
                                    : "active"
                              }
                            />
                            <Link
                              href={`/clients/${client.id}`}
                              aria-label={client.fullName}
                              className="inline-flex w-9 h-9 items-center justify-center rounded-lg hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                            >
                              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between gap-4 px-4 py-3 border-t border-line text-sm text-muted">
              <span>
                {ar.clients.showing} <Num value={total === 0 ? 0 : (page - 1) * 20 + 1} />–
                <Num value={Math.min(total, page * 20)} /> {ar.clients.of} <Num value={total} />
              </span>
              <div className="flex gap-1">
                {page > 1 ? (
                  <Link href={buildHref(urlParams, page - 1)} aria-label={ar.clients.previous} className="inline-flex w-10 h-10 items-center justify-center rounded-lg hover:bg-subtle">
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </Link>
                ) : null}
                {Array.from({ length: totalPages }).slice(0, 5).map((_, i) => {
                  const p = i + 1;
                  return (
                    <Link
                      key={p}
                      href={buildHref(urlParams, p)}
                      aria-current={p === page ? "page" : undefined}
                      className={cn(
                        "inline-flex w-10 h-10 items-center justify-center rounded-lg",
                        p === page ? "bg-primary-gradient text-white" : "hover:bg-subtle text-ink",
                      )}
                    >
                      <Num value={p} />
                    </Link>
                  );
                })}
                {page < totalPages ? (
                  <Link href={buildHref(urlParams, page + 1)} aria-label={ar.clients.next} className="inline-flex w-10 h-10 items-center justify-center rounded-lg hover:bg-subtle">
                    <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                  </Link>
                ) : null}
              </div>
            </div>
          </>
        )}
      </Card>
    </>
  );
}
