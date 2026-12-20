"use client";

import { ErrorContent } from "@/components/domain/error-content";

import "./globals.css";

/** Last-resort boundary when the root layout itself fails. */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="ar" dir="rtl">
      <body>
        <ErrorContent error={error} reset={reset} />
      </body>
    </html>
  );
}
