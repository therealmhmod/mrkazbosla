import localFont from "next/font/local";
import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";

import { NavigationProgress } from "@/components/domain/navigation-progress";
import { OfflineBanner } from "@/components/domain/offline-banner";
import { ToastHost } from "@/components/domain/toast-provider";
import { isDemoMode } from "@/lib/demo-mode";
import { ar } from "@/lib/i18n/ar";

import "./globals.css";

const plexArabic = localFont({
  src: [
    { path: "./fonts/ibm-plex-sans-arabic-arabic-400.woff2", weight: "400", style: "normal" },
    { path: "./fonts/ibm-plex-sans-arabic-latin-400.woff2", weight: "400", style: "normal" },
    { path: "./fonts/ibm-plex-sans-arabic-arabic-500.woff2", weight: "500", style: "normal" },
    { path: "./fonts/ibm-plex-sans-arabic-latin-500.woff2", weight: "500", style: "normal" },
    { path: "./fonts/ibm-plex-sans-arabic-arabic-600.woff2", weight: "600", style: "normal" },
    { path: "./fonts/ibm-plex-sans-arabic-latin-600.woff2", weight: "600", style: "normal" },
    { path: "./fonts/ibm-plex-sans-arabic-arabic-700.woff2", weight: "700", style: "normal" },
    { path: "./fonts/ibm-plex-sans-arabic-latin-700.woff2", weight: "700", style: "normal" },
  ],
  display: "swap",
});

export const metadata: Metadata = {
  title: ar.appName,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const demo = isDemoMode();
  return (
    <html
      lang="ar"
      dir="rtl"
      data-demo-mode={demo ? "1" : undefined}
      className={plexArabic.className}
    >
      <body className="min-h-screen bg-canvas text-ink antialiased">
        <Suspense fallback={null}>
          <NavigationProgress />
        </Suspense>
        <OfflineBanner />
        {children}
        <ToastHost />
      </body>
    </html>
  );
}
