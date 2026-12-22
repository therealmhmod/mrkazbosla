import { ChevronRight, MessageCircle, Pencil, Phone as PhoneIcon } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { AssessmentForm } from "@/components/domain/assessment-form";
import { Avatar } from "@/components/domain/avatar";
import { AddPaymentDialog } from "@/components/domain/add-payment-dialog";
import { Phone } from "@/components/domain/format";
import { PaymentsSection } from "@/components/domain/payments-section";
import { ProfileOverview } from "@/components/domain/profile-overview";
import { TimelineMapLazy } from "@/components/domain/timeline-map-lazy";
import { StatusChip } from "@/components/ui/badge";
import { Card, CardHead } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { getDb } from "@/db";
import { getClientBalanceInfo } from "@/db/queries/billing";
import { listSpecialists } from "@/db/queries/catalog";
import {
  getAttendedSessionsWithoutReport,
  getClientAppointments,
  getClientAssessments,
  getClientFollowups,
  getClientLinks,
  getClientTimeline,
} from "@/db/queries/timeline";
import { getClientById } from "@/db/queries/clients";
import { getAllSettings, SETTING_KEYS } from "@/db/queries/settings";
import { cairoDateString, formatDateCairo } from "@/lib/dates";
import { ar } from "@/lib/i18n/ar";
import { formatMoney, parseToPiasters } from "@/lib/money";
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

const TIMELINE_TYPES = [
  "attended",
  "no_show",
  "cancelled",
  "assessment",
  "payment",
  "refund",
  "followup",
] as const;

const EVENT_DOT: Record<string, string> = {
  attended: "#15803D",
  no_show: "#B91C1C",
  cancelled: "#78716C",
  scheduled: "#1D4ED8",
  rescheduled: "#78716C",
  assessment: "#B45309",
  payment: "#9A7208",
  refund: "#B91C1C",
  followup: "#1D4ED8",
  registration: "#78716C",
};

export default async function ClientProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    tab?: string;
    view?: string;
    types?: string;
    from?: string;
    to?: string;
  }>;
}) {
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();

  const db = getDb();
  const client = await getClientById(db, id);
  if (!client || client.archivedAt) notFound();

  const sp = await searchParams;
  const tab: TabKey = TABS.some((t) => t.key === sp.tab) ? (sp.tab as TabKey) : "overview";

  let content: React.ReactNode = null;

  if (tab === "overview") {
    content = <ProfileOverview db={db} client={client} />;
  } else if (tab === "payments") {
    content = <PaymentsSection clientId={client.id} />;
  } else if (tab === "appointments") {
    const rows = await getClientAppointments(db, client.id);
    content = (
      <Card className="overflow-hidden">
        <CardHead
          title={ar.profile.appointmentsTitle}
          actions={
            <Link
              href={`/calendar?new=1&client=${client.id}`}
              className="inline-flex items-center h-10 px-4 rounded-lg bg-primary-gradient text-sm font-medium text-white shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              {ar.profile.newAppointment}
            </Link>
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
                      <span dir="ltr">{formatTime(appointment.startsAt)}</span>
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
                  <div>
                    <h3 className="font-semibold text-ink">{report.testName}</h3>
                    <p className="text-xs text-muted mt-1">
                      <span dir="ltr">{formatDateCairo(attendedAt)}</span>
                      {specialistName ? <> · {specialistName}</> : null}
                    </p>
                  </div>
                  {report.resultSummary ? (
                    <p className="text-sm leading-relaxed text-ink/90">{report.resultSummary}</p>
                  ) : null}
                  {report.reportText ? (
                    <p className="text-sm leading-relaxed text-ink/90 whitespace-pre-wrap">{report.reportText}</p>
                  ) : null}
                  {report.fileKey ? (
                    <a
                      href={`/api/files/${report.fileKey.split("/").map(encodeURIComponent).join("/")}`}
                      className="inline-flex items-center gap-2 rounded-lg border border-line px-3 h-10 text-sm hover:bg-subtle w-fit focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                    >
                      {ar.assessments.viewFile}
                      {report.fileName ? <span dir="ltr" className="max-w-44 truncate">{report.fileName}</span> : null}
                    </a>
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
    content = await renderTimeline(db, client, sp);
  }

  // Header actions need balance/settings for the WhatsApp link + payment dialog.
  const [balanceInfo, allSettings, allSpecialists] = await Promise.all([
    getClientBalanceInfo(db, client.id),
    getAllSettings(db),
    listSpecialists(db),
  ]);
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
        href="/clients"
        className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink mb-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded"
      >
        <ChevronRight className="w-4 h-4" aria-hidden="true" />
        {ar.profile.backToClients}
      </Link>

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
              </div>
              <p className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-sm text-muted">
                <Phone value={client.phone} />
                {client.guardianName ? (
                  <span>
                    {ar.clients.guardianSection}: {client.guardianName}
                  </span>
                ) : null}
                <span>
                  {ar.profile.registeredSince} <span dir="ltr">{formatDateCairo(client.createdAt)}</span>
                </span>
              </p>
              <div className="flex flex-wrap gap-2 mt-4">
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
                <Link href={`/calendar?new=1&client=${client.id}`} className="inline-flex items-center h-10 px-4 rounded-lg border border-line text-sm font-medium hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
                  {ar.profile.newAppointment}
                </Link>
                <AddPaymentDialog
                  clientId={client.id}
                  specialists={allSpecialists.filter((s) => s.active).map((s) => ({ id: s.id, name: s.name }))}
                  currentBalancePiasters={balanceInfo.balance}
                />
                <Link
                  href={`/clients/${client.id}/edit`}
                  aria-label={ar.common.edit}
                  className="inline-flex w-10 h-10 items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  <Pencil className="w-4 h-4" aria-hidden="true" />
                </Link>
              </div>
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

function formatTime(date: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Cairo",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

async function renderTimeline(
  db: import("@/db").Db,
  client: { id: string; fullName: string; createdAt: Date },
  sp: { view?: string; types?: string; from?: string; to?: string },
) {
  const [allEvents, links] = await Promise.all([
    getClientTimeline(db, client.id),
    getClientLinks(db, client.id),
  ]);

  const selectedTypes = (sp.types ?? "")
    .split(",")
    .map((t) => t.trim())
    .filter((t): t is (typeof TIMELINE_TYPES)[number] =>
      (TIMELINE_TYPES as readonly string[]).includes(t),
    );
  const activeTypes = selectedTypes.length ? selectedTypes : [...TIMELINE_TYPES];
  const from = sp.from && /^\d{4}-\d{2}-\d{2}$/.test(sp.from) ? sp.from : null;
  const to = sp.to && /^\d{4}-\d{2}-\d{2}$/.test(sp.to) ? sp.to : null;

  const events = allEvents.filter((e) => {
    if (!activeTypes.includes(e.eventType as (typeof TIMELINE_TYPES)[number])) return false;
    const day = cairoDateString(e.eventAt);
    if (from && day < from) return false;
    if (to && day > to) return false;
    return true;
  });

  const view = sp.view === "list" ? "list" : "map";

  if (view === "list") {
    const desc = [...events].sort((a, b) => b.eventAt.getTime() - a.eventAt.getTime());
    const linkBySpecialist = new Map(links.map((l) => [l.link.specialistId, l]));
    return (
      <Card className="overflow-hidden">
        <TimelineToolbar clientId={client.id} view={view} activeTypes={activeTypes} from={from} to={to} />
        {desc.length === 0 ? (
          <EmptyState title={ar.profile.tabs.timeline} text={ar.timeline.empty} />
        ) : (
          <div className="p-6">
            <ol className="relative flex flex-col gap-1 ps-6 border-s-2 border-line ms-3">
              {desc.map((e, i) => (
                <li key={`${e.eventAt.toISOString()}-${i}`} className="relative flex items-center gap-4 py-2.5">
                  <span
                    className="absolute -start-[33px] w-4 h-4 rounded-full ring-4 ring-card"
                    style={{ background: EVENT_DOT[e.eventType] ?? "#78716C" }}
                    aria-hidden="true"
                  />
                  <span className="w-24 shrink-0 text-sm font-semibold text-ink" dir="ltr">
                    {formatDateCairo(e.eventAt)}
                  </span>
                  <span className="flex-1 text-sm text-ink">
                    {typeLabel(e.eventType)}
                    {e.label ? <> — {displayLabel(e)}</> : null}
                  </span>
                  {e.specialistId && linkBySpecialist.get(e.specialistId) ? (
                    <span className="text-sm text-muted whitespace-nowrap">
                      {linkBySpecialist.get(e.specialistId)?.specialistName}
                    </span>
                  ) : null}
                </li>
              ))}
            </ol>
          </div>
        )}
      </Card>
    );
  }

  // Map branches derived from care links + grouped events.
  const sixtyDaysAgo = new Date(Date.now() - 60 * 24 * 3600 * 1000);
  const branches = links.map((link) => {
    const branchEvents = events.filter((e) => e.specialistId === link.link.specialistId);
    const attended = branchEvents.filter((e) => e.eventType === "attended");
    const last = branchEvents.length ? branchEvents[branchEvents.length - 1]! : null;
    const inferredEnded = !link.link.endedAt && last !== null && last.eventAt < sixtyDaysAgo;
    return {
      specialistId: link.link.specialistId,
      name: link.specialistName,
      specialty: link.specialty,
      color: link.specialistColor,
      status: (link.link.endedAt || inferredEnded ? "ended" : "ongoing") as "ongoing" | "ended",
      sessionsCount: attended.length,
      firstLabel: branchEvents.length ? shortDate(branchEvents[0]!.eventAt) : "",
      lastLabel: last ? shortDate(last.eventAt) : "",
      events: branchEvents.map((e) => ({
        id: `${e.eventAt.toISOString()}-${e.eventType}`,
        type: e.eventType,
        label: displayLabel(e),
        dateLabel: shortDate(e.eventAt),
        at: e.eventAt.toISOString(),
      })),
    };
  });
  const transfers: Array<{ fromId: string; toId: string }> = [];
  for (let i = 1; i < links.length; i += 1) {
    const prev = links[i - 1]!;
    const curr = links[i]!;
    if (prev.link.endedAt) transfers.push({ fromId: prev.link.specialistId, toId: curr.link.specialistId });
  }

  return (
    <Card className="overflow-hidden">
      <TimelineToolbar clientId={client.id} view={view} activeTypes={activeTypes} from={from} to={to} />
      <TimelineMapLazy
        clientName={client.fullName}
        registeredLabel={formatDateCairo(client.createdAt)}
        branches={branches}
        transfers={transfers}
      />
      <p className="px-4 py-3 border-t border-line text-xs text-muted">{ar.timeline.legendNote}</p>
    </Card>
  );
}

function TimelineToolbar({
  clientId,
  view,
  activeTypes,
  from,
  to,
}: {
  clientId: string;
  view: string;
  activeTypes: string[];
  from: string | null;
  to: string | null;
}) {
  const segHref = (v: string) => {
    const params = new URLSearchParams({ tab: "timeline", view: v });
    if (activeTypes.length < TIMELINE_TYPES.length) params.set("types", activeTypes.join(","));
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    return `/clients/${clientId}?${params.toString()}`;
  };
  return (
    <form method="get" className="flex flex-wrap items-center gap-3 p-4 border-b border-line">
      <input type="hidden" name="tab" value="timeline" />
      <div className="inline-flex rounded-lg bg-subtle p-1 border border-line" role="group" aria-label={ar.profile.tabs.timeline}>
        <Link href={segHref("map")} aria-current={view === "map" ? "page" : undefined} className={cn("inline-flex h-8 px-3 rounded-md text-sm font-medium items-center", view === "map" ? "bg-card text-ink shadow-sm" : "text-muted hover:text-ink")}>
          {ar.timeline.mapView}
        </Link>
        <Link href={segHref("list")} aria-current={view === "list" ? "page" : undefined} className={cn("inline-flex h-8 px-3 rounded-md text-sm font-medium items-center", view === "list" ? "bg-card text-ink shadow-sm" : "text-muted hover:text-ink")}>
          {ar.timeline.listView}
        </Link>
      </div>
      <fieldset className="flex flex-wrap items-center gap-2">
        <legend className="sr-only">{ar.timeline.filterLegend}</legend>
        {TIMELINE_TYPES.map((t) => (
          <label key={t} className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full border border-line bg-card text-sm cursor-pointer">
            <input type="checkbox" name="types" value={t} defaultChecked={activeTypes.includes(t)} className="accent-[#9A7208]" />
            <span className="w-2 h-2 rounded-full" style={{ background: EVENT_DOT[t] }} aria-hidden="true" />
            {typeLabel(t)}
          </label>
        ))}
      </fieldset>
      <input type="hidden" name="view" value={view} />
      <div className="flex items-center gap-2">
        <Input type="date" dir="ltr" name="from" defaultValue={from ?? ""} aria-label={ar.calendar.date} className="h-10 w-40 text-start" />
        <Input type="date" dir="ltr" name="to" defaultValue={to ?? ""} aria-label={ar.calendar.date} className="h-10 w-40 text-start" />
      </div>
      <button type="submit" className="inline-flex items-center h-10 px-4 rounded-lg bg-primary-gradient text-white text-sm font-medium shadow-sm">
        {ar.common.search}
      </button>
    </form>
  );
}

function typeLabel(type: string): string {
  const map = ar.timeline.types as Record<string, string>;
  return map[type] ?? type;
}

function displayLabel(e: { eventType: string; label: string; amount: string | null }): string {
  if ((e.eventType === "payment" || e.eventType === "refund") && e.label in ar.billing.kinds) {
    const kindLabel = ar.billing.kinds[e.label as keyof typeof ar.billing.kinds];
    return e.amount ? `${kindLabel} ${formatMoneyText(e.amount)}` : kindLabel;
  }
  return e.label;
}

function formatMoneyText(amount: string): string {
  return formatMoney(parseToPiasters(amount));
}

function shortDate(date: Date): string {
  return formatDateCairo(date).slice(0, 5);
}
