"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Avoids spinner/skeleton flash on fast operations:
 * - Waits `delayMs` (default 150ms) before becoming true.
 * - Once visible, stays true for at least `minVisibleMs` (default 400ms).
 */
export function useDelayedPending(
  pending: boolean,
  delayMs = 150,
  minVisibleMs = 400,
): boolean {
  const [visible, setVisible] = useState(false);
  const shownAtRef = useRef<number | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;

    if (pending) {
      if (!visible) {
        timer = setTimeout(() => {
          shownAtRef.current = Date.now();
          setVisible(true);
        }, delayMs);
      }
    } else if (visible) {
      const elapsed = shownAtRef.current ? Date.now() - shownAtRef.current : minVisibleMs;
      const remaining = Math.max(0, minVisibleMs - elapsed);
      timer = setTimeout(() => {
        shownAtRef.current = null;
        setVisible(false);
      }, remaining);
    }

    return () => {
      if (timer !== undefined) clearTimeout(timer);
    };
  }, [pending, visible, delayMs, minVisibleMs]);

  return visible;
}

export function getLongWaitThresholdMs(): number {
  const raw = process.env.NEXT_PUBLIC_LONG_WAIT_MS;
  if (raw) {
    const parsed = Number.parseInt(raw, 10);
    if (Number.isFinite(parsed) && parsed >= 200) return parsed;
  }
  return 5_000;
}

/**
 * Returns true once `pending` has remained true longer than `thresholdMs`
 * (default 5000ms, overridable in tests via NEXT_PUBLIC_LONG_WAIT_MS).
 */
export function useLongWait(
  pending: boolean,
  thresholdMs: number = getLongWaitThresholdMs(),
): boolean {
  const [longWait, setLongWait] = useState(false);

  useEffect(() => {
    if (!pending) {
      const reset = setTimeout(() => setLongWait(false), 0);
      return () => clearTimeout(reset);
    }
    const timer = setTimeout(() => setLongWait(true), thresholdMs);
    return () => clearTimeout(timer);
  }, [pending, thresholdMs]);

  return pending && longWait;
}
