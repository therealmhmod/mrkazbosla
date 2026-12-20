"use client";

import { CalendarClock, CalendarX, Pencil, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Avatar } from "@/components/domain/avatar";
import { Money, Phone } from "@/components/domain/format";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/input";
import { StatusChip } from "@/components/ui/badge";
import { ar } from "@/lib/i18n/ar";
import { parseToPiasters } from "@/lib/money";
import { cancelAppointment } from "@/server/actions/appointments";

export type PanelAppointment = {
  id: string;
  clientId: string;
  clientName: string;
  clientPhone: string;
  specialistName: string;
  specialistColor: string;
  serviceName: string;
  servicePrice: string;
  status: string;
  dateLabel: string;
  timeLabel: string;
  notes: string;
};

export function AppointmentPanel({
  appointment,
  closeHref,
  editHref,
  rescheduleHref,
}: {
  appointment: PanelAppointment;
  closeHref: string;
  editHref: string;
  rescheduleHref: string;
}) {
  const router = useRouter();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState<string>(ar.calendar.cancelReasons[0] ?? "");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function close() {
    router.push(closeHref);
  }

  function confirmCancel() {
    startTransition(async () => {
      setError(null);
      const result = await cancelAppointment({ id: appointment.id, reason });
      if (result.ok) {
        setCancelOpen(false);
        router.push(closeHref);
        router.refresh();
      } else {
        setError(result.error);
      }
    });
  }

  const rows: Array<[string, React.ReactNode]> = [
    [ar.calendar.service, appointment.serviceName],
    [ar.calendar.specialist, appointment.specialistName],
    [ar.calendar.date, appointment.dateLabel],
    [ar.calendar.time, appointment.timeLabel],
    [ar.calendar.price, <Money key="price" piasters={parseToPiasters(appointment.servicePrice)} />],
    ...(appointment.notes ? [[ar.calendar.notes, appointment.notes] as [string, React.ReactNode]] : []),
  ];

  return (
    <>
      <button type="button" aria-label={ar.shell.close} onClick={close} className="fixed inset-0 z-40 bg-ink/30" />
      <aside
        className="fixed inset-y-0 end-0 z-50 w-full max-w-md flex flex-col bg-card shadow-2xl border-s border-line"
        role="dialog"
        aria-modal="true"
        aria-label={ar.calendar.detailsTitle}
      >
        <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-4 border-b border-line">
          <h2 className="text-lg font-semibold text-ink">{ar.calendar.detailsTitle}</h2>
          <button
            type="button"
            onClick={close}
            aria-label={ar.shell.close}
            className="inline-flex w-10 h-10 items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          <div className="flex items-center gap-3 mb-5">
            <Avatar name={appointment.clientName} className="w-12 h-12 text-sm" />
            <div className="flex-1 min-w-0">
              <Link href={`/clients/${appointment.clientId}/edit`} className="text-lg font-semibold text-ink hover:text-primary-700">
                {appointment.clientName}
              </Link>
              <p className="text-sm text-muted">
                <Phone value={appointment.clientPhone} />
              </p>
            </div>
            <StatusChip
              statusKey={appointment.status}
              label={ar.statusLabels[appointment.status as keyof typeof ar.statusLabels] ?? appointment.status}
            />
          </div>

          <dl className="rounded-xl border border-line divide-y divide-line text-sm">
            {rows.map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 px-4 py-3">
                <dt className="text-muted">{label}</dt>
                <dd className="font-medium text-ink text-end">{value}</dd>
              </div>
            ))}
          </dl>

          {appointment.status === "scheduled" ? (
            <div className="grid grid-cols-2 gap-2 mt-5">
              <Link
                href={rescheduleHref}
                className="inline-flex items-center justify-center gap-2 h-12 px-4 rounded-lg border border-line bg-card text-base font-medium hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                <CalendarClock className="w-4 h-4" aria-hidden="true" />
                {ar.calendar.reschedule}
              </Link>
              <button
                type="button"
                onClick={() => setCancelOpen(true)}
                className="inline-flex items-center justify-center gap-2 h-12 px-4 rounded-lg border border-red-200 bg-red-50 text-base font-medium text-red-700 hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40"
              >
                <CalendarX className="w-4 h-4" aria-hidden="true" />
                {ar.calendar.cancelAppointment}
              </button>
            </div>
          ) : null}
        </div>

        <div className="flex items-center gap-2 px-6 py-4 border-t border-line bg-subtle/60">
          <Link
            href={editHref}
            className="inline-flex items-center gap-2 h-10 px-4 rounded-lg border border-line bg-card text-sm font-medium hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <Pencil className="w-4 h-4" aria-hidden="true" />
            {ar.calendar.edit}
          </Link>
          <Link
            href={`/clients/${appointment.clientId}/edit`}
            className="inline-flex items-center h-10 px-4 rounded-lg text-sm font-medium text-primary-700 hover:bg-primary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            {ar.calendar.clientProfile}
          </Link>
        </div>
      </aside>

      <Dialog
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title={ar.calendar.cancelConfirmTitle}
        footer={
          <>
            <Button variant="danger" onClick={confirmCancel} disabled={isPending}>
              {ar.calendar.cancelAppointment}
            </Button>
            <Button variant="ghost" onClick={() => setCancelOpen(false)}>
              {ar.common.cancel}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <p className="text-sm leading-relaxed text-ink/90">{ar.calendar.cancelConfirmText}</p>
          <Field label={ar.calendar.cancelReason} htmlFor="cancel-reason">
            <Select id="cancel-reason" value={reason} onChange={(e) => setReason(e.target.value)}>
              {ar.calendar.cancelReasons.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </Select>
          </Field>
          {error ? (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          ) : null}
        </div>
      </Dialog>
    </>
  );
}
