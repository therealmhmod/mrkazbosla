import { Avatar } from "@/components/domain/avatar";
import { SettingsForm } from "@/components/domain/settings-form";
import { Card, PageHead } from "@/components/ui/card";
import { getDb } from "@/db";
import { getAllSettings, SETTING_KEYS } from "@/db/queries/settings";
import { ar } from "@/lib/i18n/ar";
import { requireStaffOrRedirect } from "@/lib/require-staff";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await requireStaffOrRedirect();
  const db = getDb();
  const all = await getAllSettings(db);
  const delayDays = Number(all[SETTING_KEYS.followupDelayDays] ?? "1");

  return (
    <>
      <PageHead title={ar.settingsPage.title} subtitle={ar.settingsPage.subtitle} />
      <div className="flex flex-col gap-6">
        <SettingsForm
          initialTemplate={all[SETTING_KEYS.whatsappTemplate] ?? ""}
          initialDelayDays={Number.isNaN(delayDays) ? 1 : delayDays}
          initialCenterPhone={all[SETTING_KEYS.centerPhone] ?? ""}
        />

        <Card>
          <div className="grid gap-6 p-6 lg:grid-cols-[260px_1fr]">
            <div>
              <h2 className="font-semibold text-ink">{ar.settingsPage.staffSection}</h2>
              <p className="text-sm text-muted mt-1 leading-relaxed">{ar.settingsPage.staffSectionHint}</p>
            </div>
            <div className="rounded-xl border border-line divide-y divide-line">
              <div className="flex flex-wrap items-center gap-3 p-3">
                <Avatar name={user.name ?? user.email} color="#B45309" />
                <div className="flex-1 min-w-40">
                  <p className="text-sm font-medium text-ink">{user.name ?? user.email}</p>
                  <p className="text-xs text-muted" dir="ltr" style={{ textAlign: "right" }}>
                    {user.email}
                  </p>
                </div>
                <span className="rounded-md bg-subtle border border-line px-2 py-0.5 text-xs">
                  {ar.shell.receptionRole}
                </span>
              </div>
            </div>
          </div>
        </Card>
      </div>
    </>
  );
}
