import { Compass } from "lucide-react";
import Link from "next/link";

import { ar } from "@/lib/i18n/ar";
import { cn } from "@/lib/utils";

import { BackButton } from "./back-link";

export function NotFoundContent({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center gap-4 px-6",
        compact ? "py-16" : "min-h-screen py-16",
      )}
    >
      <span className="inline-flex w-16 h-16 items-center justify-center rounded-2xl bg-primary-gradient text-white">
        <Compass className="w-8 h-8" aria-hidden="true" />
      </span>
      <h1 className="text-2xl font-bold text-ink">{ar.errors.notFoundTitle}</h1>
      <p className="text-sm text-muted max-w-md leading-relaxed">{ar.errors.notFoundText}</p>
      <div className="flex items-center gap-2 mt-2">
        <Link
          href="/"
          className="inline-flex items-center justify-center h-11 px-5 rounded-lg bg-primary-gradient text-sm font-medium shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          {ar.errors.backHome}
        </Link>
        <BackButton />
      </div>
    </div>
  );
}
