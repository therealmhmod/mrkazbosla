"use client";

import { AlertCircle, CheckCircle2, X } from "lucide-react";
import { useEffect, useState } from "react";

import { ar } from "@/lib/i18n/ar";

type ToastVariant = "success" | "error" | "info";
export type ToastOptions = {
  actionLabel?: string;
  onAction?: () => void | Promise<void>;
  durationMs?: number;
};

type ToastItem = {
  id: number;
  message: string;
  variant: ToastVariant;
  actionLabel?: string;
  onAction?: () => void | Promise<void>;
};

const TOAST_EVENT = "bousla:toast";

/** Trigger a polite Arabic toast from any client component without Context re-renders. */
export function showToast(
  message: string,
  variant: ToastVariant = "success",
  options?: ToastOptions,
): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent(TOAST_EVENT, { detail: { message, variant, ...options } }),
  );
}

export function ToastHost() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    let seq = 1;
    function onToast(event: Event) {
      const detail = (
        event as CustomEvent<{
          message: string;
          variant?: ToastVariant;
          actionLabel?: string;
          onAction?: () => void | Promise<void>;
          durationMs?: number;
        }>
      ).detail;
      if (!detail?.message) return;
      const id = seq++;
      const item: ToastItem = {
        id,
        message: detail.message,
        variant: detail.variant ?? "success",
        actionLabel: detail.actionLabel,
        onAction: detail.onAction,
      };
      setToasts((prev) => [...prev.slice(-2), item]);
      const ttl = detail.durationMs ?? (detail.onAction ? 6500 : 3600);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, ttl);
    }

    window.addEventListener(TOAST_EVENT, onToast);
    return () => window.removeEventListener(TOAST_EVENT, onToast);
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="no-print fixed bottom-20 md:bottom-6 end-4 z-50 flex flex-col gap-2 max-w-sm"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          data-testid="bousla-toast"
          className={`toast-in flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium shadow-lg ${
            t.variant === "error"
              ? "border-red-200 bg-red-50 text-red-900"
              : "border-emerald-200 bg-emerald-50 text-emerald-950"
          }`}
        >
          {t.variant === "error" ? (
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
          )}
          <span className="flex-1">{t.message}</span>
          {t.actionLabel && t.onAction ? (
            <button
              type="button"
              data-testid="bousla-toast-undo"
              onClick={() => {
                const fn = t.onAction;
                setToasts((prev) => prev.filter((x) => x.id !== t.id));
                void fn?.();
              }}
              className="shrink-0 rounded-md bg-white/80 px-2.5 py-1 text-xs font-semibold text-primary-700 hover:bg-white border border-emerald-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              {t.actionLabel}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
            aria-label={ar.common.close}
            className="p-0.5 text-current/60 hover:text-current"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}
