"use client";

import { WifiOff } from "lucide-react";
import { useEffect, useState } from "react";

import { ar } from "@/lib/i18n/ar";

import { showToast } from "./toast-provider";

/**
 * Displays a calm Arabic banner whenever the browser goes offline and
 * announces reconnection politely when back online.
 */
export function OfflineBanner() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const sync = () => setOffline(!navigator.onLine);
    const onOffline = () => setOffline(true);
    const onOnline = () => {
      setOffline(false);
      showToast(ar.loading.backOnline, "success");
    };

    const t = setTimeout(sync, 0);
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    return () => {
      clearTimeout(t);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
    };
  }, []);

  if (!offline) return null;

  return (
    <div
      role="alert"
      aria-live="assertive"
      data-testid="offline-banner"
      className="no-print flex items-center justify-center gap-2 bg-red-600 text-white px-4 py-2 text-xs font-medium"
    >
      <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span>{ar.loading.offlineBanner}</span>
    </div>
  );
}
