import Link from "next/link";

import { Avatar } from "@/components/domain/avatar";
import { EndCareButton } from "@/components/domain/end-care-button";
import { Phone } from "@/components/domain/format";
import { StatusChip } from "@/components/ui/badge";
import { Card, CardHead } from "@/components/ui/card";
import type { Db } from "@/db";
import {
  getClientLinks,
  getClientTimeline,
  getRelatedClients,
  type ClientLinkRow,
} from "@/db/queries/timeline";
import { formatDateCairo } from "@/lib/dates";
import { ar } from "@/lib/i18n/ar";
import { formatMoney, parseToPiasters } from "@/lib/money";

export type ProfileClient = {
  id: string;
  fullName: string;
  phone: string;
  caseSummary: string;
  guardianName: string | null;
  guardianRelation: string | null;
  guardianPhone: string | null;
  guardianSecondPhone: string | null;
  defaultDiscount: string;
  discountReason: string | null;
};

function SpecialistCard({
  clientId,
  link,
  sessionsCount,
}: {
  clientId: string;
  link: ClientLinkRow;
  sessionsCount: number;
}) {
  const ongoing = !link.link.endedAt;
  return (
    <div className="flex items-center gap-3 rounded-xl border border-line p-3">
      <Avatar name={link.specialistName} color={link.specialistColor} className="w-10 h-10 text-xs" />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-ink truncate">{link.specialistName}</p>
        <p className="text-xs text-muted">
          {link.specialty} · {formatDateCairo(link.link.startedAt)}
          {link.link.endedAt ? ` – ${formatDateCairo(link.link.endedAt)}` : ""} ·{" "}
          <span dir="ltr">{sessionsCount}</span> {ar.profile.sessionsCount}
        </p>
      </div>
      <StatusChip
        statusKey={ongoing ? "ongoing" : "ended"}
        label={ongoing ? ar.timeline.ongoing : ar.timeline.ended}
      />
      {ongoing ? <EndCareButton clientId={clientId} specialistId={link.link.specialistId} /> : null}
    </div>
  );
}

export async function ProfileOverview({ db, client }: { db: Db; client: ProfileClient }) {
  const [links, related, events] = await Promise.all([
    getClientLinks(db, client.id),
    getRelatedClients(db, client.id),
    getClientTimeline(db, client.id),
  ]);
  const sessionsBySpecialist = new Map<string, number>();
  for (const e of events) {
    if (e.eventType === "attended" && e.specialistId) {
      sessionsBySpecialist.set(e.specialistId, (sessionsBySpecialist.get(e.specialistId) ?? 0) + 1);
    }
  }
  const ongoingLinks = links.filter((l) => !l.link.endedAt);
  const pastLinks = links.filter((l) => l.link.endedAt);
  const discount = parseToPiasters(client.defaultDiscount);

  const kv = (label: string, value: React.ReactNode) => (
    <div key={label} className="flex justify-between gap-4 py-2.5 border-b border-line last:border-0 text-sm">
      <dt className="text-muted">{label}</dt>
      <dd className="font-medium text-ink text-end">{value}</dd>
    </div>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="lg:col-span-2 flex flex-col gap-6">
        <Card>
          <CardHead title={ar.profile.caseSummary} />
          <div className="px-5 pb-5 text-sm leading-loose text-ink/90">
            {client.caseSummary ? (
              <p>{client.caseSummary}</p>
            ) : (
              <p className="text-muted">{ar.common.emptyGeneric}</p>
            )}
          </div>
        </Card>
        <Card>
          <CardHead title={ar.profile.currentSpecialists} />
          <div className="grid sm:grid-cols-2 gap-3 px-5 pb-5">
            {ongoingLinks.length ? (
              ongoingLinks.map((link) => (
                <SpecialistCard
                  key={link.link.id}
                  clientId={client.id}
                  link={link}
                  sessionsCount={sessionsBySpecialist.get(link.link.specialistId) ?? 0}
                />
              ))
            ) : (
              <p className="text-sm text-muted">{ar.common.emptyGeneric}</p>
            )}
          </div>
          {pastLinks.length ? (
            <>
              <CardHead title={ar.profile.pastSpecialists} />
              <div className="grid sm:grid-cols-2 gap-3 px-5 pb-5">
                {pastLinks.map((link) => (
                  <SpecialistCard
                    key={link.link.id}
                    clientId={client.id}
                    link={link}
                    sessionsCount={sessionsBySpecialist.get(link.link.specialistId) ?? 0}
                  />
                ))}
              </div>
            </>
          ) : null}
        </Card>
      </div>

      <div className="flex flex-col gap-6">
        {client.guardianName ? (
          <Card>
            <CardHead title={ar.profile.guardian} />
            <dl className="px-5 pb-4">
              {kv(ar.clients.guardianName, client.guardianName)}
              {client.guardianRelation ? kv(ar.clients.guardianRelation, client.guardianRelation) : null}
              {client.guardianPhone ? kv(ar.clients.guardianPhone, <Phone key="gp" value={client.guardianPhone} />) : null}
              {client.guardianSecondPhone
                ? kv(ar.clients.guardianSecondPhone, <Phone key="gp2" value={client.guardianSecondPhone} />)
                : null}
            </dl>
          </Card>
        ) : null}

        <Card>
          <CardHead title={ar.profile.defaultDiscount} />
          <div className="px-5 pb-5 flex items-center justify-between gap-3">
            <p className="text-2xl font-bold text-ink">{formatMoney(discount)}</p>
            <p className="text-xs text-muted max-w-40 leading-relaxed">
              {ar.profile.discountPerSession}
              {client.discountReason ? (
                <>
                  {" "}
                  ({client.discountReason})
                </>
              ) : null}
            </p>
          </div>
        </Card>

        {related.length ? (
          <Card>
            <CardHead title={ar.profile.relatedClients} />
            <ul className="px-2 pb-3">
              {related.map(({ relationType, related: rel }) => (
                <li key={rel.id}>
                  <Link
                    href={`/clients/${rel.id}`}
                    className="flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                  >
                    <Avatar name={rel.fullName} color="#B45309" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-ink truncate">{rel.fullName}</p>
                      {relationType ? <p className="text-xs text-muted">{relationType}</p> : null}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        ) : null}
      </div>
    </div>
  );
}
