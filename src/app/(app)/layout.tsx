import type { ReactNode } from "react";

import { AppShell } from "@/components/domain/app-shell";
import { isDemoBannerEnabled, isDemoMode } from "@/lib/demo-mode";
import { requireStaffOrRedirect } from "@/lib/require-staff";

/** Protected app area: real session validation lives here (plus every action/route). */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await requireStaffOrRedirect();
  return (
    <AppShell
      userLabel={user.name ?? user.email}
      isDemo={isDemoMode()}
      showDemoBanner={isDemoBannerEnabled()}
    >
      {children}
    </AppShell>
  );
}
