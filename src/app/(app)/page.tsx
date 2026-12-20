import Link from "next/link";

import { Card, CardHead, PageHead } from "@/components/ui/card";
import { ar } from "@/lib/i18n/ar";
import { requireStaffOrRedirect } from "@/lib/require-staff";

export default async function DashboardPage() {
  const user = await requireStaffOrRedirect();
  const firstName = (user.name ?? user.email).split(" ")[0];

  return (
    <>
      <PageHead
        title={`${ar.dashboard.welcome}، ${firstName}`}
        subtitle={ar.dashboard.title}
        actions={
          <>
            <Link
              href="/clients/new"
              className="inline-flex items-center h-10 px-4 rounded-lg border border-line bg-card text-sm font-medium hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              {ar.shell.newClient}
            </Link>
            <Link
              href="/calendar?new=1"
              className="inline-flex items-center h-10 px-4 rounded-lg bg-primary-gradient text-sm font-medium shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              {ar.shell.newAppointment}
            </Link>
          </>
        }
      />
      <Card>
        <CardHead title={ar.dashboard.title} />
        <p className="px-5 pb-5 text-sm leading-relaxed text-ink/90">{ar.dashboard.stage0Note}</p>
      </Card>
    </>
  );
}
