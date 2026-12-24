"use client";

import { LogOut } from "lucide-react";
import { useState } from "react";

import { dispatchNavStart } from "@/components/domain/navigation-progress";
import { Spinner } from "@/components/ui/spinner";
import { authClient } from "@/lib/auth/client";
import { ar } from "@/lib/i18n/ar";

export function SignOutButton() {
  const [signingOut, setSigningOut] = useState(false);

  async function onClick() {
    if (signingOut) return;
    setSigningOut(true);
    dispatchNavStart();
    try {
      await authClient.signOut();
    } finally {
      // Full page load so no authenticated state lingers in this tab.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/login");
    }
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={signingOut}
      aria-busy={signingOut || undefined}
      aria-label={signingOut ? ar.loading.signingOut : ar.shell.signOut}
      className="inline-flex w-10 h-10 items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-ink disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
    >
      {signingOut ? (
        <Spinner size="sm" />
      ) : (
        <LogOut className="w-5 h-5" aria-hidden="true" />
      )}
    </button>
  );
}
