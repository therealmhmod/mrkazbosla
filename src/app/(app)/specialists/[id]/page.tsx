import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ArchiveSpecialistButton } from "@/components/domain/archive-specialist-button";
import { Avatar } from "@/components/domain/avatar";
import { Phone } from "@/components/domain/format";
import { SpecialistForm } from "@/components/domain/specialist-form";
import { SpecialistHoursForm } from "@/components/domain/specialist-hours";
import { SpecialistServicesMatrix } from "@/components/domain/specialist-matrix";
import { StatusChip } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { getDb } from "@/db";
import {
  getSpecialistById,
  getSpecialistHours,
  getSpecialistServiceMatrix,
} from "@/db/queries/catalog";
import { ar } from "@/lib/i18n/ar";
import { cn } from "@/lib/utils";
import { uuidSchema } from "@/lib/validators/core";

export const dynamic = "force-dynamic";

const TABS = [
  { key: "info", label: ar.specialists.tabs.info },
  { key: "services", label: ar.specialists.tabs.services },
  { key: "hours", label: ar.specialists.tabs.hours },
  { key: "statement", label: ar.specialists.tabs.statement },
] as const;

type TabKey = (typeof TABS)[number]["key"];

export default async function SpecialistProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();

  const db = getDb();
  const specialist = await getSpecialistById(db, id);
  if (!specialist || specialist.archivedAt) notFound();

  const { tab: tabParam } = await searchParams;
  const tab: TabKey = TABS.some((t) => t.key === tabParam) ? (tabParam as TabKey) : "info";

  let content: React.ReactNode;
  if (tab === "info") {
    content = (
      <div className="flex flex-col gap-4">
        <Card className="p-6">
          <SpecialistForm
            initial={{
              id: specialist.id,
              name: specialist.name,
              specialty: specialist.specialty,
              phone: specialist.phone ?? "",
              email: specialist.email ?? "",
              color: specialist.color,
              active: specialist.active,
            }}
          />
        </Card>
        <div className="flex justify-end">
          <ArchiveSpecialistButton id={specialist.id} />
        </div>
      </div>
    );
  } else if (tab === "services") {
    const matrix = await getSpecialistServiceMatrix(db, specialist.id);
    content = (
      <Card className="overflow-hidden pb-2">
        <SpecialistServicesMatrix
          specialistId={specialist.id}
          rows={matrix.map((row) => ({
            serviceId: row.service.id,
            serviceName: row.service.name,
            price: row.service.price,
            specialistShare: row.specialistShare,
            available: row.available,
          }))}
        />
      </Card>
    );
  } else if (tab === "hours") {
    const hours = await getSpecialistHours(db, specialist.id);
    content = (
      <Card className="overflow-hidden pb-2">
        <SpecialistHoursForm
          specialistId={specialist.id}
          days={hours.map((h) => ({
            dayOfWeek: h.dayOfWeek,
            isDayOff: h.isDayOff,
            startTime: h.startTime,
            endTime: h.endTime,
          }))}
        />
      </Card>
    );
  } else {
    content = (
      <Card>
        <EmptyState title={ar.common.comingSoonTitle} text={ar.common.comingSoonText} />
      </Card>
    );
  }

  return (
    <>
      <Link
        href="/specialists"
        className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink mb-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded"
      >
        <ChevronRight className="w-4 h-4" aria-hidden="true" />
        {ar.specialists.backToList}
      </Link>

      <Card className="mb-6">
        <div className="flex flex-wrap items-center gap-4 p-5">
          <Avatar name={specialist.name} color={specialist.color} className="w-14 h-14 text-base" />
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold text-ink">{specialist.name}</h1>
              <StatusChip
                statusKey={specialist.active ? "active" : "paused"}
                label={specialist.active ? ar.statusLabels.active : ar.statusLabels.paused}
              />
            </div>
            <p className="text-sm text-muted mt-1">
              {specialist.specialty}
              {specialist.phone ? (
                <>
                  {" · "}
                  <Phone value={specialist.phone} />
                </>
              ) : null}
            </p>
          </div>
        </div>
      </Card>

      <nav className="flex gap-1 border-b border-line overflow-x-auto mb-6" aria-label={ar.specialists.title}>
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`/specialists/${specialist.id}?tab=${t.key}`}
            aria-current={tab === t.key ? "page" : undefined}
            className={cn(
              "inline-flex items-center px-4 h-11 text-sm font-medium border-b-2 -mb-px whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
              tab === t.key
                ? "border-primary text-primary-700"
                : "border-transparent text-muted hover:text-ink",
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
