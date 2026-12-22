import { ChevronRight, Pencil } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Avatar } from "@/components/domain/avatar";
import { Phone } from "@/components/domain/format";
import { PaymentsSection } from "@/components/domain/payments-section";
import { StatusChip } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { getDb } from "@/db";
import { getClientById } from "@/db/queries/clients";
import { ar } from "@/lib/i18n/ar";
import { uuidSchema } from "@/lib/validators/core";

export const dynamic = "force-dynamic";

/**
 * Interim client profile (Stage 3): header + payments/ledger.
 * Full tabbed profile (overview/timeline/…) arrives in Stage 5.
 */
export default async function ClientProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();

  const db = getDb();
  const client = await getClientById(db, id);
  if (!client || client.archivedAt) notFound();

  return (
    <>
      <Link
        href="/clients"
        className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink mb-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded"
      >
        <ChevronRight className="w-4 h-4" aria-hidden="true" />
        {ar.clients.backToList}
      </Link>

      <Card className="mb-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-5 p-5">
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
            </p>
          </div>
          <Link
            href={`/clients/${client.id}/edit`}
            className="inline-flex items-center gap-2 h-10 px-4 rounded-lg border border-line bg-card text-sm font-medium hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <Pencil className="w-4 h-4" aria-hidden="true" />
            {ar.common.edit}
          </Link>
        </div>
      </Card>

      <PaymentsSection clientId={client.id} />
    </>
  );
}
