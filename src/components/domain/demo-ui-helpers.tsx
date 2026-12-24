"use client";

import { Check, Copy, FlaskConical, MessageCircle, Phone, RotateCcw, X } from "lucide-react";
import { useEffect, useState } from "react";

import { ar } from "@/lib/i18n/ar";

type PreviewState =
  | { kind: "whatsapp"; phone: string; message: string }
  | { kind: "tel"; phone: string }
  | null;

export function DemoUiHelpers({
  showBanner,
  confirmOpen,
  onConfirmOpenChange,
}: {
  showBanner: boolean;
  confirmOpen: boolean;
  onConfirmOpenChange: (open: boolean) => void;
}) {
  const [bannerVisible, setBannerVisible] = useState(showBanner);
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [preview, setPreview] = useState<PreviewState>(null);
  const [copied, setCopied] = useState(false);

  // Intercept WhatsApp & tel: links so recording never leaves the app
  useEffect(() => {
    function onDocumentClick(event: MouseEvent) {
      const target = event.target as HTMLElement | null;
      const anchor = target?.closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      const href = anchor.getAttribute("href") ?? "";

      if (href.startsWith("https://wa.me/")) {
        event.preventDefault();
        event.stopPropagation();
        try {
          const url = new URL(href);
          const phone = `+${url.pathname.replace(/^\/+/, "")}`;
          const message = url.searchParams.get("text") ?? "";
          setCopied(false);
          setPreview({ kind: "whatsapp", phone, message });
        } catch {
          setCopied(false);
          setPreview({ kind: "whatsapp", phone: "", message: "" });
        }
        return;
      }

      if (href.startsWith("tel:")) {
        event.preventDefault();
        event.stopPropagation();
        const phone = href.slice(4);
        setPreview({ kind: "tel", phone });
      }
    }

    document.addEventListener("click", onDocumentClick, true);
    return () => document.removeEventListener("click", onDocumentClick, true);
  }, []);

  async function runReset() {
    setResetting(true);
    setResetError(null);
    try {
      const res = await fetch("/api/demo/reset", { method: "POST" });
      if (!res.ok) {
        setResetError(ar.demo.resetError);
        setResetting(false);
        return;
      }
      window.location.reload();
    } catch {
      setResetError(ar.demo.resetError);
      setResetting(false);
    }
  }

  async function copyWhatsAppMessage(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <>
      {bannerVisible ? (
        <div
          data-testid="demo-banner"
          className="no-print flex flex-wrap items-center justify-between gap-2 bg-amber-100/95 border-b border-amber-300 px-4 py-1.5 text-xs text-amber-950"
        >
          <div className="flex items-center gap-2 font-medium">
            <FlaskConical className="w-3.5 h-3.5 text-amber-700 shrink-0" aria-hidden="true" />
            <span>{ar.demo.bannerText}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setResetError(null);
                onConfirmOpenChange(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-amber-400 bg-white/80 px-2.5 py-1 text-xs font-medium text-amber-950 hover:bg-white"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              {ar.demo.resetButton}
            </button>
            <button
              type="button"
              onClick={() => setBannerVisible(false)}
              aria-label={ar.demo.dismissBanner}
              className="inline-flex items-center justify-center rounded-md p-1 text-amber-900 hover:bg-amber-200/70"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}

      {confirmOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="demo-reset-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-line bg-card p-6 shadow-xl">
            <h2 id="demo-reset-title" className="text-base font-bold text-ink">
              {ar.demo.resetConfirmTitle}
            </h2>
            <p className="mt-2 text-sm text-muted">{ar.demo.resetConfirmText}</p>
            {resetError ? (
              <p role="alert" className="mt-3 text-sm text-red-700">
                {resetError}
              </p>
            ) : null}
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={resetting}
                onClick={() => onConfirmOpenChange(false)}
                className="h-10 rounded-lg border border-line px-4 text-sm font-medium text-ink hover:bg-subtle disabled:opacity-60"
              >
                {ar.common.cancel}
              </button>
              <button
                type="button"
                disabled={resetting}
                onClick={runReset}
                className="h-10 rounded-lg bg-amber-600 px-4 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
              >
                {resetting ? ar.demo.resetting : ar.demo.resetConfirmAction}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {preview ? (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="demo-contact-preview"
          aria-labelledby="demo-preview-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
        >
          <div className="w-full max-w-lg rounded-xl border border-line bg-card p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                {preview.kind === "whatsapp" ? (
                  <span className="inline-flex w-9 h-9 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
                    <MessageCircle className="w-5 h-5" aria-hidden="true" />
                  </span>
                ) : (
                  <span className="inline-flex w-9 h-9 items-center justify-center rounded-lg bg-blue-100 text-blue-700">
                    <Phone className="w-5 h-5" aria-hidden="true" />
                  </span>
                )}
                <div>
                  <h2 id="demo-preview-title" className="text-base font-bold text-ink">
                    {preview.kind === "whatsapp"
                      ? ar.demo.whatsappPreviewTitle
                      : ar.demo.telPreviewTitle}
                  </h2>
                  <p className="text-xs text-muted mt-0.5">
                    {preview.kind === "whatsapp"
                      ? ar.demo.whatsappPreviewNote
                      : ar.demo.telPreviewNote}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreview(null)}
                aria-label={ar.common.close}
                className="rounded-lg p-1.5 text-muted hover:bg-subtle hover:text-ink"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 rounded-lg border border-line bg-subtle p-3 text-sm">
              <span className="text-muted">{ar.demo.recipientLabel}: </span>
              <span dir="ltr" className="font-mono font-semibold text-ink">
                {preview.phone}
              </span>
            </div>

            {preview.kind === "whatsapp" ? (
              <div className="mt-3">
                <p className="text-xs font-medium text-muted mb-1.5">{ar.demo.messageLabel}</p>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-sm leading-relaxed text-ink whitespace-pre-wrap">
                  {preview.message || "—"}
                </div>
              </div>
            ) : null}

            <div className="mt-5 flex items-center justify-end gap-2">
              {preview.kind === "whatsapp" && preview.message ? (
                <button
                  type="button"
                  onClick={() => copyWhatsAppMessage(preview.message)}
                  className="inline-flex items-center gap-1.5 h-10 rounded-lg border border-line px-4 text-sm font-medium text-ink hover:bg-subtle"
                >
                  {copied ? (
                    <Check className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                  ) : (
                    <Copy className="w-4 h-4" aria-hidden="true" />
                  )}
                  {copied ? ar.demo.copiedMessage : ar.demo.copyMessage}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setPreview(null)}
                className="h-10 rounded-lg bg-primary-gradient px-4 text-sm font-semibold text-white"
              >
                {ar.common.close}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
