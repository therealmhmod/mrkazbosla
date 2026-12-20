"use client";

import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

import { ar } from "@/lib/i18n/ar";
import { cn } from "@/lib/utils";

/**
 * Accessible modal on the native <dialog> element: Escape closes, focus is
 * trapped by the browser, and the backdrop click dismisses. RTL-safe.
 */
export function Dialog({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === ref.current) onClose();
      }}
      className={cn(
        "w-[calc(100vw-2rem)] rounded-2xl bg-card shadow-xl border border-line p-0 backdrop:bg-ink/40",
        wide ? "max-w-xl" : "max-w-lg",
      )}
      aria-label={title}
    >
      <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-4 border-b border-line">
        <div>
          <h2 className="text-lg font-semibold text-ink">{title}</h2>
          {subtitle ? <p className="text-sm text-muted mt-0.5">{subtitle}</p> : null}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={ar.shell.close}
          className="inline-flex w-10 h-10 items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>
      <div className="px-6 py-5 max-h-[70vh] overflow-y-auto">{children}</div>
      {footer ? (
        <div className="flex items-center justify-start gap-2 px-6 py-4 border-t border-line bg-subtle/60 rounded-b-2xl">
          {footer}
        </div>
      ) : null}
    </dialog>
  );
}
