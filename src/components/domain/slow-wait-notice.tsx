"use client";

import { useEffect, useState } from "react";

import { Spinner } from "@/components/ui/spinner";
import { ar } from "@/lib/i18n/ar";
import { getLongWaitThresholdMs } from "@/lib/use-delayed-pending";

const FIRST_LOAD_KEY = "bousla_session_warmed";

/**
 * Mounted inside route `loading.tsx` skeletons and long-running regions.
 * - Silent for the first ~2.5s (cold start) / 5s (normal navigation) so fast
 *   loads stay clean.
 * - On a slow first load of the session (e.g., Neon cold start), shows a calm
 *   Arabic warm-up message.
 * - After 5s, announces "ما زال التحميل جارياً…" politely via aria-live.
 */
export function SlowWaitNotice({
  pending = true,
  className = "",
}: {
  pending?: boolean;
  className?: string;
}) {
  const [phase, setPhase] = useState<"idle" | "cold" | "slow">("idle");

  useEffect(() => {
    if (!pending) return;

    let isColdStart = false;
    const isDemo =
      typeof document !== "undefined" && document.documentElement.dataset.demoMode === "1";
    if (!isDemo) {
      try {
        isColdStart = !sessionStorage.getItem(FIRST_LOAD_KEY);
      } catch {
        isColdStart = false;
      }
    }

    const slowMs = getLongWaitThresholdMs();
    const coldMs = Math.min(2_500, Math.floor(slowMs / 2));

    const coldTimer = isColdStart
      ? setTimeout(() => setPhase((p) => (p === "idle" ? "cold" : p)), coldMs)
      : undefined;
    const slowTimer = setTimeout(() => setPhase("slow"), slowMs);

    return () => {
      if (coldTimer !== undefined) clearTimeout(coldTimer);
      clearTimeout(slowTimer);
    };
  }, [pending]);

  if (!pending || phase === "idle") return null;

  const text = phase === "cold" ? ar.loading.coldStart : ar.loading.stillLoading;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="slow-wait-notice"
      className={`inline-flex items-center gap-2 rounded-lg border border-primary/20 bg-primary-50/80 px-3 py-2 text-xs font-medium text-primary-700 ${className}`}
    >
      <Spinner size="xs" />
      <span>{text}</span>
    </div>
  );
}

/** Marks the browser session as warmed once the first authenticated page renders. */
export function SessionWarmMarker() {
  useEffect(() => {
    try {
      sessionStorage.setItem(FIRST_LOAD_KEY, "1");
    } catch {
      // ignore storage errors
    }
  }, []);
  return null;
}
