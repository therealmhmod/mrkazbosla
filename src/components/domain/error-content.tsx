"use client";

import { CircleAlert } from "lucide-react";
import { useEffect } from "react";

import { ar } from "@/lib/i18n/ar";

/** Friendly error UI: no stack traces, no SQL, only an opaque reference id. */
export function ErrorContent({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Log only the reference digest server-side style: name + digest, no payloads/PII.
    console.error("[error-boundary]", error.name, error.digest ?? "no-digest");
  }, [error]);

  return (
    <div className="flex flex-col items-center justify-center text-center gap-4 px-6 py-16">
      <span className="inline-flex w-16 h-16 items-center justify-center rounded-2xl bg-red-50 text-red-600">
        <CircleAlert className="w-8 h-8" aria-hidden="true" />
      </span>
      <h1 className="text-2xl font-bold text-ink">{ar.errors.errorTitle}</h1>
      <p className="text-sm text-muted max-w-md leading-relaxed">{ar.errors.errorText}</p>
      {error.digest ? (
        <p className="text-xs text-muted">
          {ar.errors.errorRef}: <span dir="ltr">{error.digest}</span>
        </p>
      ) : null}
      <button
        type="button"
        onClick={reset}
        className="inline-flex items-center justify-center h-11 px-5 rounded-lg bg-primary-gradient text-sm font-medium shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
      >
        {ar.errors.retry}
      </button>
    </div>
  );
}
