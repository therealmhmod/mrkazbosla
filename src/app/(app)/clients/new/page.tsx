import { ClientForm } from "@/components/domain/client-form";
import { PageHead } from "@/components/ui/card";
import { getDb } from "@/db";
import { listClients } from "@/db/queries/clients";
import { ar } from "@/lib/i18n/ar";

export const dynamic = "force-dynamic";

export default async function NewClientPage() {
  const db = getDb();
  const { rows } = await listClients(db, { pageSize: 100 });
  return (
    <>
      <PageHead title={ar.clients.formTitleNew} subtitle={ar.clients.formHint} />
      <ClientForm
        clientOptions={rows.map((c) => ({ id: c.id, fullName: c.fullName, phone: c.phone }))}
        initialRelated={[]}
      />
    </>
  );
}
