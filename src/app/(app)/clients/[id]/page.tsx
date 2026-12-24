import { ChevronRight, MessageCircle, Pencil, Phone as PhoneIcon } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { AssessmentForm } from "@/components/domain/assessment-form";
import { Avatar } from "@/components/domain/avatar";
import { AddPaymentDialog } from "@/components/domain/add-payment-dialog";
import { Phone } from "@/components/domain/format";
import { LifecycleRowActions } from "@/components/domain/lifecycle-action-dialog";
import { PaymentsSection } from "@/components/domain/payments-section";
import { ProfileOverview } from "@/components/domain/profile-overview";
import {
  DeleteAssessmentFileButton,
  DeleteAssessmentReportButton,
} from "@/components/domain/void-and-delete-buttons";
import {
  TIMELINE_FILTER_TYPES,
  type TimelineLane,
  type TimelineOverviewPayload,
  type TimelineTransfer,
  type TimelineViewMode,
} from "@/components/domain/timeline/timeline-types";
import { TimelineWorkspace } from "@/components/domain/timeline/timeline-workspace";
import { StatusChip } from "@/components/ui/badge";
import { Card, CardHead } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { getDb } from "@/db";
import { getClientBalanceInfo } from "@/db/queries/billing";
import { listSpecialists } from "@/db/queries/catalog";
import {
  getAttendedSessionsWithoutReport,
  getClientAppointments,
  getClientAssessments,
  getClientFollowups,
  getClientLinks,
  getClientTimelineAggregates,
  getClientTimelineEventsPage,
} from "@/db/queries/timeline";
import { getClientById } from "@/db/queries/clients";
import { getAllSettings, SETTING_KEYS } from "@/db/queries/settings";
import {
  formatDateCairo,
  formatTimeCairo,
  parseOptionalDateRange,
  parseSearchParamList,
  parseSearchParamString,
  todayCairo,
} from "@/lib/dates";
import { ar } from "@/lib/i18n/ar";
import { cn } from "@/lib/utils";
import { buildWhatsAppLink } from "@/lib/whatsapp";
import { uuidSchema } from "@/lib/validators/core";

export const dynamic = "force-dynamic";

const TABS = [
  { key: "overview", label: ar.profile.tabs.overview },
  { key: "timeline", label: ar.profile.tabs.timeline },
  { key: "appointments", label: ar.profile.tabs.appointments },
  { key: "payments", label: ar.profile.tabs.payments },
  { key: "tests", label: ar.profile.tabs.tests },
  { key: "followups", label: ar.profile.tabs.followups },
] as const;

type TabKey = (typeof TABS)[number]["key"];

export default async function ClientProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    tab?: string | string[];
    view?: string | string[];
    types?: string | string[];
    from?: string | string[];
    to?: string | string[];
  }>;
}) {
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();

  const db = getDb();
  const client = await getClientById(db, id);
  if (!client) notFound();

  const isAnonymized = client.anonymizedAt !== null;
  const isTrashed = client.deletedAt !== null;
  const isArchived = client.archivedAt !== null;
  const isActive = !isAnonymized && !isTrashed && !isArchived;

  const sp = await searchParams;
  const tabParam = parseSearchParamString(sp.tab);
  const tab: TabKey = TABS.some((t) => t.key === tabParam) ? (tabParam as TabKey) : "overview";

  // Header actions need balance/settings for the WhatsApp link + payment dialog.
  const [balanceInfo, allSettings, allSpecialists] = await Promise.all([
    getClientBalanceInfo(db, client.id),
    getAllSettings(db),
    listSpecialists(db),
  ]);

  let content: React.ReactNode = null;

  if (tab === "overview") {
    content = <ProfileOverview db={db} client={client} />;
  } else if (tab === "payments") {
    content = (
      <PaymentsSection
        clientId={client.id}
        canAddPayment={isActive || (isArchived && !isTrashed && !isAnonymized && balanceInfo.balance < 0)}
      />
    );
  } else if (tab === "appointments") {
    const rows = await getClientAppointments(db, client.id);
    content = (
      <Card className="overflow-hidden">
        <CardHead
          title={ar.profile.appointmentsTitle}
          actions={
            isActive ? (
              <Link
                href={`/calendar?new=1&client=${client.id}`}
                className="inline-flex items-center h-10 px-4 rounded-lg bg-primary-gradient text-sm font-medium text-white shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                {ar.profile.newAppointment}
              </Link>
            ) : null
          }
        />
        {rows.length === 0 ? (
          <EmptyState title={ar.profile.appointmentsTitle} text={ar.common.emptyGeneric} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-start text-xs font-medium text-muted border-b border-line bg-subtle/60">
                  <th scope="col" className="px-4 py-3 font-medium text-start">{ar.calendar.date}</th>
                  <th scope="col" className="px-4 py-3 font-medium text-start">{ar.calendar.time}</th>
                  <th scope="col" className="px-4 py-3 font-medium text-start">{ar.calendar.specialist}</th>
                  <th scope="col" className="px-4 py-3 font-medium text-start">{ar.calendar.service}</th>
                  <th scope="col" className="px-4 py-3 font-medium text-start">{ar.common.status}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ appointment, specialistName, serviceName }) => (
                  <tr key={appointment.id} className="border-b border-line last:border-0">
                    <td className="px-4 py-3 align-middle"><span dir="ltr">{formatDateCairo(appointment.startsAt)}</span></td>
                    <td className="px-4 py-3 align-middle">
                      <span dir="ltr">{formatTimeCairo(appointment.startsAt)}</span>
                    </td>
                    <td className="px-4 py-3 align-middle">{specialistName}</td>
                    <td className="px-4 py-3 align-middle text-muted">{serviceName}</td>
                    <td className="px-4 py-3 align-middle">
                      <StatusChip
                        statusKey={appointment.status}
                        label={ar.statusLabels[appointment.status as keyof typeof ar.statusLabels] ?? appointment.status}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    );
  } else if (tab === "tests") {
    const [assessments, sessionsWithoutReport] = await Promise.all([
      getClientAssessments(db, client.id),
      getAttendedSessionsWithoutReport(db, client.id),
    ]);
    content = (
      <div className="flex flex-col gap-6">
        {assessments.length === 0 ? (
          <Card>
            <EmptyState title={ar.assessments.emptyTitle} text={ar.assessments.emptyText} />
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {assessments.map(({ report, specialistName, attendedAt }) => (
              <Card key={report.id}>
                <div className="p-5 flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-semibold text-ink">{report.testName}</h3>
                      <p className="text-xs text-muted mt-1">
                        <span dir="ltr">{formatDateCairo(attendedAt)}</span>
                        {specialistName ? <> · {specialistName}</> : null}
                      </p>
                    </div>
                    {!isAnonymized ? <DeleteAssessmentReportButton reportId={report.id} /> : null}
                  </div>
                  {report.resultSummary ? (
                    <p className="text-sm leading-relaxed text-ink/90">{report.resultSummary}</p>
                  ) : null}
                  {report.reportText ? (
                    <p className="text-sm leading-relaxed text-ink/90 whitespace-pre-wrap">{report.reportText}</p>
                  ) : null}
                  {report.fileKey ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={`/api/files/${report.fileKey.split("/").map(encodeURIComponent).join("/")}`}
                        className="inline-flex items-center gap-2 rounded-lg border border-line px-3 h-10 text-sm hover:bg-subtle w-fit focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                      >
                        {ar.assessments.viewFile}
                        {report.fileName ? <span dir="ltr" className="max-w-44 truncate">{report.fileName}</span> : null}
                      </a>
                      {!isAnonymized ? <DeleteAssessmentFileButton reportId={report.id} /> : null}
                    </div>
                  ) : null}
                </div>
              </Card>
            ))}
          </div>
        )}
        <AssessmentForm
          sessions={sessionsWithoutReport.map(({ session, serviceName, specialistName }) => ({
            id: session.id,
            label: `${formatDateCairo(session.attendedAt)} — ${serviceName}${specialistName ? ` — ${specialistName}` : ""}`,
            serviceName,
          }))}
        />
      </div>
    );
  } else if (tab === "followups") {
    const rows = await getClientFollowups(db, client.id);
    content = (
      <Card>
        <CardHead title={ar.profile.tabs.followups} />
        {rows.length === 0 ? (
          <EmptyState title={ar.profile.tabs.followups} text={ar.profile.followupsEmpty} />
        ) : (
          <ol className="px-5 pb-5 flex flex-col gap-3">
            {rows.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-line p-3">
                <span dir="ltr" className="text-sm font-semibold text-ink">
                  {f.weekStart.split("-").reverse().join("/")}
                </span>
                <StatusChip
                  statusKey={f.status}
                  label={ar.statusLabels[f.status as keyof typeof ar.statusLabels] ?? f.status}
                />
                <span className="text-xs text-muted">
                  {ar.followups.dueOn}: <span dir="ltr">{f.dueDate.split("-").reverse().join("/")}</span>
                </span>
                {f.note ? <p className="text-sm text-ink/90 w-full">{f.note}</p> : null}
              </li>
            ))}
          </ol>
        )}
      </Card>
    );
  } else if (tab === "timeline") {
    content = await renderTimeline(db, client, sp, balanceInfo.balance);
  }

  const whatsappHref = buildWhatsAppLink(client.whatsappPhone ?? client.phone, allSettings[SETTING_KEYS.whatsappTemplate] ?? "", {
    client_name: client.fullName.split(" ")[0] ?? client.fullName,
    specialist_name: "",
    last_session_date: "",
    center_phone: allSettings[SETTING_KEYS.centerPhone] ?? "",
  });
  const telHref = `tel:${(client.whatsappPhone ?? client.phone).replace(/[^\d+]/g, "")}`;

  return (
    <>
      <Link
        href={isTrashed ? "/clients?view=trash" : isArchived ? "/clients?view=archived" : "/clients"}
        className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink mb-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded"
      >
        <ChevronRight className="w-4 h-4" aria-hidden="true" />
        {ar.profile.backToClients}
      </Link>

      {isAnonymized ? (
        <div className="mb-4 rounded-xl border border-line bg-subtle px-4 py-3 text-sm text-ink/85">
          {ar.lifecycle.banners.clientAnonymized}
        </div>
      ) : isTrashed ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
          <span>{ar.lifecycle.banners.clientTrashed}</span>
          <LifecycleRowActions
            entityKind="client"
            entityId={client.id}
            entityName={client.fullName}
            state="trash"
            redirectOnChange="/clients?view=trash"
          />
        </div>
      ) : isArchived ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <div>
            <p className="font-medium">{ar.lifecycle.banners.clientArchived}</p>
            {balanceInfo.balance < 0 ? (
              <p className="text-xs text-amber-800 mt-0.5">{ar.lifecycle.banners.clientArchivedDebtHint}</p>
            ) : null}
          </div>
          <LifecycleRowActions
            entityKind="client"
            entityId={client.id}
            entityName={client.fullName}
            state="archived"
          />
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[1fr_320px] mb-6">
        <Card>
          <div className="flex flex-col sm:flex-row sm:items-center gap-5 p-5 h-full">
            <Avatar name={client.fullName} className="w-16 h-16 text-lg" />
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-bold text-ink">{client.fullName}</h1>
                <StatusChip
                  statusKey={client.status}
                  label={ar.statusLabels[client.status as keyof typeof ar.statusLabels] ?? client.status}
                />
                {client.isChild ? (
                  <span className="rounded-md bg-accent-50 px-2 py-0.5 text-xs font-medium text-accent-700">
                    {ar.clients.childBadge}
                  </span>
                ) : null}
                {isAnonymized ? (
                  <span className="rounded-md bg-subtle border border-line px-2 py-0.5 text-xs font-medium text-muted">
                    {ar.lifecycle.badges.anonymized}
                  </span>
                ) : isTrashed ? (
                  <span className="rounded-md bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">
                    {ar.lifecycle.badges.trashed}
                  </span>
                ) : isArchived ? (
                  <span className="rounded-md bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                    {ar.lifecycle.badges.archived}
                  </span>
                ) : null}
              </div>
              <p className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-sm text-muted">
                {!isAnonymized && client.phone ? <Phone value={client.phone} /> : null}
                {!isAnonymized && client.guardianName ? (
                  <span>
                    {ar.clients.guardianSection}: {client.guardianName}
                  </span>
                ) : null}
                <span>
                  {ar.profile.registeredSince} <span dir="ltr">{formatDateCairo(client.createdAt)}</span>
                </span>
              </p>
              {!isAnonymized ? (
                <div className="flex flex-wrap items-center gap-2 mt-4">
                  <a href={telHref} className="inline-flex items-center gap-2 h-10 px-4 rounded-lg border border-line text-sm font-medium hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
                    <PhoneIcon className="w-4 h-4" aria-hidden="true" />
                    {ar.profile.call}
                  </a>
                  {whatsappHref ? (
                    <a href={whatsappHref} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 h-10 px-4 rounded-lg border border-line text-sm font-medium hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
                      <MessageCircle className="w-4 h-4 text-green-700" aria-hidden="true" />
                      {ar.profile.whatsapp}
                    </a>
                  ) : null}
                  {isActive ? (
                    <Link href={`/calendar?new=1&client=${client.id}`} className="inline-flex items-center h-10 px-4 rounded-lg border border-line text-sm font-medium hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
                      {ar.profile.newAppointment}
                    </Link>
                  ) : null}
                  {isActive || (isArchived && !isTrashed && balanceInfo.balance < 0) ? (
                    <AddPaymentDialog
                      clientId={client.id}
                      specialists={allSpecialists.filter((s) => s.active).map((s) => ({ id: s.id, name: s.name }))}
                      currentBalancePiasters={balanceInfo.balance}
                    />
                  ) : null}
                  {isActive ? (
                    <>
                      <Link
                        href={`/clients/${client.id}/edit`}
                        aria-label={ar.common.edit}
                        className="inline-flex w-10 h-10 items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                      >
                        <Pencil className="w-4 h-4" aria-hidden="true" />
                      </Link>
                      <LifecycleRowActions
                        entityKind="client"
                        entityId={client.id}
                        entityName={client.fullName}
                        state="active"
                      />
                    </>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        </Card>
      </div>

      <nav className="flex gap-1 border-b border-line overflow-x-auto mb-6" aria-label={ar.nav.clients}>
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`/clients/${client.id}?tab=${t.key}`}
            aria-current={tab === t.key ? "page" : undefined}
            className={cn(
              "inline-flex items-center px-4 h-11 text-sm font-medium border-b-2 -mb-px whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
              tab === t.key ? "border-primary text-primary-700" : "border-transparent text-muted hover:text-ink",
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      {content}
    </>
  );
}

async function renderTimeline(
  db: import("@/db").Db,
  client: { id: string; fullName: string; createdAt: Date },
  sp: {
    view?: string | string[];
    types?: string | string[];
    from?: string | string[];
    to?: string | string[];
  },
  balancePiasters: number,
) {
  const selectedTypes = parseSearchParamList(sp.types).filter(
    (t): t is (typeof TIMELINE_FILTER_TYPES)[number] =>
      (TIMELINE_FILTER_TYPES as readonly string[]).includes(t),
  );
  const activeTypes = selectedTypes.length ? selectedTypes : [...TIMELINE_FILTER_TYPES];
  const range = parseOptionalDateRange(sp.from, sp.to);
  const rawView = parseSearchParamString(sp.view);
  const view: TimelineViewMode =
    rawView === "map" ? "map" : rawView === "list" ? "list" : "swimlanes";
  const today = todayCairo();

  const queryTypes =
    activeTypes.length === TIMELINE_FILTER_TYPES.length
      ? [...activeTypes, "registration"]
      : activeTypes;

  const [agg, links, listPage] = await Promise.all([
    range.invalidRange
      ? Promise.resolve({
          summary: { attended: 0, noShow: 0, cancelled: 0, assessments: 0, payments: 0, followups: 0, total: 0 },
          months: [],
          buckets: [],
        })
      : getClientTimelineAggregates(db, client.id, {
          from: range.from,
          to: range.to,
          types: queryTypes,
        }),
    getClientLinks(db, client.id),
    view === "list" && !range.invalidRange
      ? getClientTimelineEventsPage(db, client.id, {
          from: range.from,
          to: range.to,
          types: queryTypes,
          order: "desc",
          limit: 50,
        })
      : Promise.resolve({ events: [], nextCursor: null }),
  ]);

  const sixtyDaysAgo = new Date(Date.now() - 60 * 24 * 3600 * 1000).toISOString().slice(0, 10);
  const lanes: TimelineLane[] = links.map((l) => {
    const laneBuckets = agg.buckets.filter((b) => b.laneKey === l.link.specialistId);
    const sessionsCount = laneBuckets.reduce((s, b) => s + b.attendedCount, 0);
    const totalEvents = laneBuckets.reduce((s, b) => s + b.count, 0);
    const firstDate = laneBuckets.length ? laneBuckets[0]!.firstDay : null;
    const lastDate = laneBuckets.length ? laneBuckets[laneBuckets.length - 1]!.lastDay : null;
    const inferredEnded = !l.link.endedAt && lastDate !== null && lastDate < sixtyDaysAgo;
    return {
      laneKey: l.link.specialistId,
      isGeneral: false,
      specialistId: l.link.specialistId,
      name: l.specialistName,
      specialty: l.specialty,
      color: l.specialistColor,
      status: l.link.endedAt || inferredEnded ? "ended" : "ongoing",
      sessionsCount,
      totalEvents,
      firstDate,
      lastDate,
    };
  });

  const generalBuckets = agg.buckets.filter((b) => b.laneKey === "general");
  if (generalBuckets.length > 0) {
    lanes.push({
      laneKey: "general",
      isGeneral: true,
      specialistId: null,
      name: ar.timeline.generalLane,
      specialty: ar.timeline.generalLaneHint,
      color: "#9A7208",
      status: "general",
      sessionsCount: 0,
      totalEvents: generalBuckets.reduce((s, b) => s + b.count, 0),
      firstDate: generalBuckets[0]!.firstDay,
      lastDate: generalBuckets[generalBuckets.length - 1]!.lastDay,
    });
  }

  const transfers: TimelineTransfer[] = [];
  for (let i = 1; i < links.length; i += 1) {
    const prev = links[i - 1]!;
    const curr = links[i]!;
    if (prev.link.endedAt) {
      transfers.push({
        fromId: prev.link.specialistId,
        toId: curr.link.specialistId,
        fromName: prev.specialistName,
        toName: curr.specialistName,
        at: prev.link.endedAt.toISOString(),
      });
    }
  }

  const payload: TimelineOverviewPayload = {
    clientId: client.id,
    clientName: client.fullName,
    summary: {
      registrationDate: formatDateCairo(client.createdAt),
      ...agg.summary,
      currentSpecialists: lanes
        .filter((l) => !l.isGeneral && l.status === "ongoing")
        .map((l) => ({ id: l.specialistId!, name: l.name, color: l.color })),
      balancePiasters,
    },
    months: agg.months,
    lanes,
    buckets: agg.buckets,
    transfers,
    initialListEvents: listPage.events,
    initialListNextCursor: listPage.nextCursor,
  };

  return (
    <TimelineWorkspace
      data={payload}
      view={view}
      activeTypes={activeTypes}
      from={range.from}
      to={range.to}
      invalidRange={range.invalidRange}
      todayCairoDate={today}
    />
  );
}
