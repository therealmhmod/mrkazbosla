"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

const NAV_START_EVENT = "bousla:nav-start";

/** Trigger the global top progress bar for programmatic router.push / filter changes. */
export function dispatchNavStart(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(NAV_START_EVENT));
  }
}

/**
 * Slim RTL-aware global top progress bar (~1 KB gzipped, zero dependencies).
 * Starts immediately (<16 ms) on internal link clicks or `dispatchNavStart()`
 * and finishes cleanly when the route/query settles.
 */
export function NavigationProgress() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const routeKey = `${pathname ?? ""}?${searchParams?.toString() ?? ""}`;

  const [progress, setProgress] = useState(0);
  const [visible, setVisible] = useState(false);
  const trickleRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const safetyRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finishRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeRef = useRef(false);

  const clearTimers = useCallback(() => {
    if (trickleRef.current) {
      clearInterval(trickleRef.current);
      trickleRef.current = null;
    }
    if (safetyRef.current) {
      clearTimeout(safetyRef.current);
      safetyRef.current = null;
    }
    if (finishRef.current) {
      clearTimeout(finishRef.current);
      finishRef.current = null;
    }
  }, []);

  const start = useCallback(() => {
    clearTimers();
    activeRef.current = true;
    setVisible(true);
    setProgress(18);
    trickleRef.current = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 90) return prev;
        const step = prev < 50 ? 12 : prev < 75 ? 6 : 2;
        return Math.min(90, prev + step);
      });
    }, 240);
    // Safety cap: never stay stuck forever if navigation is aborted
    safetyRef.current = setTimeout(() => {
      activeRef.current = false;
      clearTimers();
      setVisible(false);
      setProgress(0);
    }, 22_000);
  }, [clearTimers]);

  // Finish whenever the route/query changes
  useEffect(() => {
    if (!activeRef.current) return;
    activeRef.current = false;
    clearTimers();
    const t1 = setTimeout(() => setProgress(100), 0);
    finishRef.current = setTimeout(() => {
      setVisible(false);
      setProgress(0);
    }, 220);
    return () => clearTimeout(t1);
  }, [routeKey, clearTimers]);

  // Listen to internal <a> clicks and programmatic nav events
  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      const target = event.target as HTMLElement | null;
      const anchor = target?.closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      if (anchor.target && anchor.target !== "_self") return;
      if (anchor.hasAttribute("download")) return;

      const href = anchor.getAttribute("href") ?? "";
      if (
        !href ||
        href.startsWith("#") ||
        href.startsWith("mailto:") ||
        href.startsWith("tel:") ||
        href.startsWith("https://wa.me/") ||
        href.startsWith("/api/files/")
      ) {
        return;
      }

      try {
        const nextUrl = new URL(anchor.href, window.location.href);
        if (nextUrl.origin !== window.location.origin) return;
        const currentUrl = new URL(window.location.href);
        if (nextUrl.pathname === currentUrl.pathname && nextUrl.search === currentUrl.search) {
          return;
        }
        start();
      } catch {
        // ignore invalid href
      }
    }

    function onManualStart() {
      start();
    }

    document.addEventListener("click", onClick, true);
    window.addEventListener(NAV_START_EVENT, onManualStart);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener(NAV_START_EVENT, onManualStart);
      clearTimers();
    };
  }, [start, clearTimers]);

  if (!visible) return null;

  return (
    <div
      aria-hidden="true"
      data-testid="nav-progress-bar"
      className="no-print fixed top-0 inset-x-0 z-[60] h-[3px] pointer-events-none"
    >
      <div
        className="h-full bousla-progress-bar"
        style={{ width: `${progress}%`, marginInlineStart: 0 }}
      />
    </div>
  );
}
