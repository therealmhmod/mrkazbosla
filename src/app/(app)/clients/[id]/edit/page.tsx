import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";

import { ArchiveClientButton } from "@/components/domain/archive-client-button";
import { ClientForm } from "@/components/domain/client-form";
import { PageHead } from "@/components/ui/card";
import { clientRelations, getDb } from "@/db";
import { getClientById, listClients } from "@/db/queries/clients";
import { ar } from "@/lib/i18n/ar";
import { uuidSchema } from "@/lib/validators/core";

export const dynamic = "force-dynamic";

export default async function EditClientPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();

  const db = getDb();
  const client = await getClientById(db, id);
  if (!client || client.archivedAt) notFound();

  const [{ rows }, relatedRows] = await Promise.all([
    listClients(db, { pageSize: 100, includeArchived: true }),
    db
      .select({
        clientId: clientRelations.relatedClientId,
        relationType: clientRelations.relationType,
      })
      .from(clientRelations)
      .where(eq(clientRelations.clientId, client.id)),
  ]);

  return (
    <>
      <PageHead title={ar.clients.formTitleEdit} subtitle={client.fullName} />
      <ClientForm
        clientId={client.id}
        clientOptions={rows.map((c) => ({ id: c.id, fullName: c.fullName, phone: c.phone }))}
        initialRelated={relatedRows.map((r) => ({
          clientId: r.clientId,
          relationType: r.relationType,
        }))}
        initial={{
          fullName: client.fullName,
          phone: client.phone,
          secondPhone: client.secondPhone ?? "",
          whatsappPhone: client.whatsappPhone ?? "",
          dateOfBirth: client.dateOfBirth ?? "",
          gender: client.gender === "female" ? "female" : "male",
          isChild: client.isChild,
          guardianName: client.guardianName ?? "",
          guardianRelation: client.guardianRelation ?? "",
          guardianPhone: client.guardianPhone ?? "",
          guardianSecondPhone: client.guardianSecondPhone ?? "",
          caseSummary: client.caseSummary,
          referralSource: client.referralSource ?? "",
          defaultDiscount: client.defaultDiscount,
          discountReason: client.discountReason ?? "",
          status:
            client.status === "active" || client.status === "inactive" ? client.status : "new",
        }}
      />
      <div className="flex justify-end mt-4">
        <ArchiveClientButton id={client.id} />
      </div>
    </>
  );
}
