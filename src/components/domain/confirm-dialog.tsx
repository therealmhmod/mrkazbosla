"use client";

import { useState, useTransition, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { ar } from "@/lib/i18n/ar";

export function ConfirmButton({
  label,
  title,
  text,
  confirmLabel,
  danger = true,
  onConfirm,
  children,
}: {
  label: string;
  title: string;
  text: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => Promise<void>;
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function confirm() {
    startTransition(async () => {
      try {
        await onConfirm();
        setOpen(false);
      } catch {
        setError(ar.actionErrors.generic);
      }
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={label}
        className="inline-flex items-center justify-center h-10 px-4 rounded-lg border border-red-200 bg-red-50 text-sm font-medium text-red-700 hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40"
      >
        {children ?? label}
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={title}
        footer={
          <>
            <Button variant={danger ? "danger" : "primary"} onClick={confirm} disabled={isPending}>
              {confirmLabel}
            </Button>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {ar.common.cancel}
            </Button>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-ink/90">{text}</p>
        {error ? (
          <p role="alert" className="text-sm text-red-700 mt-3">
            {error}
          </p>
        ) : null}
      </Dialog>
    </>
  );
}
