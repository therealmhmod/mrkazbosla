"use client";

import { useRouter } from "next/navigation";

import { ar } from "@/lib/i18n/ar";

export function BackButton({ className }: { className?: string }) {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => router.back()}
      className={
        className ??
        "inline-flex items-center justify-center h-10 px-4 rounded-lg border border-line bg-card text-sm font-medium text-ink hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
      }
    >
      {ar.errors.back}
    </button>
  );
}
