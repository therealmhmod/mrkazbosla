"use client";

import { useLinkStatus } from "next/link";

import { Spinner } from "@/components/ui/spinner";

/**
 * Renders an instant inline micro-spinner inside any Next.js `<Link>` while
 * navigation to that link is pending (uses built-in Next 16 `useLinkStatus`).
 */
export function NavLinkIndicator({ className }: { className?: string }) {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return (
    <Spinner
      size="xs"
      className={className ?? "text-primary-700 ms-auto"}
    />
  );
}
