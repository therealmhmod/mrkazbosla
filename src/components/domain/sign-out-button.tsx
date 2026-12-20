"use client";

import { LogOut } from "lucide-react";

import { authClient } from "@/lib/auth/client";
import { ar } from "@/lib/i18n/ar";

export function SignOutButton() {
  async function onClick() {
    await authClient.signOut();
    // Full page load so no authenticated state lingers in this tab.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/login");
  }

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ar.shell.signOut}
      className="inline-flex w-10 h-10 items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
    >
      <LogOut className="w-5 h-5" aria-hidden="true" />
    </button>
  );
}
