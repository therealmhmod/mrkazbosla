"use client";

import { ExternalLink, X } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";

import { ar } from "@/lib/i18n/ar";
import { formatMoney, parseToPiasters } from "@/lib/money";

import {
  EventShapeGlyph,
  formatIsoDateTimeCairo,
  formatTimelineEventTitle,
  getEventVisual,
} from "./event-marker";
import type { TimelineEventItem } from "./timeline-types";

export function EventDetailsPanel({
  clientId,
  event,
  onClose,
}: {
  clientId: string;
  event: TimelineEventItem | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!event) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [event, onClose]);

  if (!event) return null;

  const visual = getEventVisual(event.eventType);
  const { date, time } = formatIsoDateTimeCairo(event.eventAt);
  const title = formatTimelineEventTitle(event);

  let relatedHref: string | null = null;
  let relatedLabel: string = ar.timeline.openRelated;
  let isExternalFile = false;

  if (event.eventType === "assessment" && event.fileKey) {
    relatedHref = `/api/files/${event.fileKey.split("/").map(encodeURIComponent).join("/")}`;
    relatedLabel = ar.timeline.openFile;
    isExternalFile = true;
  } else if (event.eventType === "assessment") {
    relatedHref = `/clients/${clientId}?tab=tests`;
    relatedLabel = ar.profile.tabs.tests;
  } else if (event.appointmentId) {
    const cairoDay = date.split("/").reverse().join("-");
    relatedHref = `/calendar?view=day&date=${cairoDay}&appt=${event.appointmentId}`;
    relatedLabel = ar.timeline.openCalendar;
  } else if (event.paymentId) {
    relatedHref = `/clients/${clientId}?tab=payments`;
    relatedLabel = ar.timeline.openPayments;
  } else if (event.followupId) {
    relatedHref = `/clients/${clientId}?tab=followups`;
    relatedLabel = ar.timeline.openFollowups;
  }

  return (
    <>
      <button
        type="button"
        aria-label={ar.shell.close}
        onClick={onClose}
        className="fixed inset-0 z-40 bg-ink/30"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={ar.timeline.detailsTitle}
        className="fixed z-50 bg-card shadow-2xl border-line inset-x-0 bottom-0 max-h-[82vh] rounded-t-2xl border-t lg:inset-y-0 lg:inset-x-auto lg:end-0 lg:w-96 lg:max-h-none lg:rounded-none lg:border-t-0 lg:border-s flex flex-col"
      >
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-line">
          <div className="flex items-center gap-2.5 min-w-0">
            <EventShapeGlyph type={event.eventType} size="md" />
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted">{visual.label}</p>
              <h2 className="text-base font-semibold text-ink truncate">{title}</h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={ar.shell.close}
            className="inline-flex w-9 h-9 items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <dl className="flex-1 overflow-y-auto p-5 flex flex-col gap-4 text-sm">
          <div className="flex items-center justify-between border-b border-line pb-3">
            <dt className="text-muted">{ar.common.date}</dt>
            <dd className="font-medium text-ink" dir="ltr">
              {date} · {time}
            </dd>
          </div>

          <div className="flex items-center justify-between border-b border-line pb-3">
            <dt className="text-muted">{ar.calendar.specialist}</dt>
            <dd className="font-medium text-ink">{event.specialistName ?? ar.timeline.noSpecialist}</dd>
          </div>

          {event.amount ? (
            <div className="flex items-center justify-between border-b border-line pb-3">
              <dt className="text-muted">{ar.billing.amount}</dt>
              <dd className="font-semibold text-ink" dir="ltr">
                {formatMoney(parseToPiasters(event.amount))}
              </dd>
            </div>
          ) : null}

          {relatedHref ? (
            <div className="pt-2">
              {isExternalFile ? (
                <a
                  href={relatedHref}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex w-full items-center justify-center gap-2 h-10 px-4 rounded-lg bg-primary-gradient text-white text-sm font-medium shadow-sm"
                >
                  <ExternalLink className="w-4 h-4" aria-hidden="true" />
                  {relatedLabel}
                </a>
              ) : (
                <Link
                  href={relatedHref}
                  onClick={onClose}
                  className="inline-flex w-full items-center justify-center gap-2 h-10 px-4 rounded-lg bg-primary-gradient text-white text-sm font-medium shadow-sm"
                >
                  <ExternalLink className="w-4 h-4" aria-hidden="true" />
                  {relatedLabel}
                </Link>
              )}
            </div>
          ) : null}
        </dl>
      </aside>
    </>
  );
}
