"use client";

import { TriangleAlert, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";

import { Avatar } from "@/components/domain/avatar";
import { SlowWaitNotice } from "@/components/domain/slow-wait-notice";
import { showToast } from "@/components/domain/toast-provider";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { runWithTimeout } from "@/lib/action-timeout";
import { ar } from "@/lib/i18n/ar";
import { formatMoney, parseToPiasters } from "@/lib/money";
import {
  checkAppointmentConflicts,
  createAppointment,
  rescheduleAppointment,
  updateAppointment,
} from "@/server/actions/appointments";

export type DrawerClient = {
  id: string;
  fullName: string;
  phone: string;
  defaultDiscount: string;
};
export type DrawerSpecialist = { id: string; name: string; specialty: string; color: string };
export type OfferedService = {
  serviceId: string;
  name: string;
  price: string;
  durationMinutes: number;
  specialistShare: string;
};

type ConflictState = {
  specialistConflict: { clientName: string; startTime: string; endTime: string } | null;
  clientConflict: { specialistName: string; startTime: string; endTime: string } | null;
  suggestions: string[];
} | null;

function hrefWithDate(closeHref: string, date: string): string {
  const [path, query = ""] = closeHref.split("?");
  const params = new URLSearchParams(query);
  params.delete("appt");
  params.delete("edit");
  params.delete("reschedule");
  params.delete("new");
  params.set("view", "week");
  params.set("date", date);
  return `${path}?${params.toString()}`;
}

export function AppointmentDrawer({
  mode,
  closeHref,
  clients,
  specialists,
  offeredBySpecialist,
  initial,
  defaultDate,
  defaultTime,
  defaultClientId,
}: {
  mode: "create" | "edit" | "reschedule";
  closeHref: string;
  clients: DrawerClient[];
  specialists: DrawerSpecialist[];
  offeredBySpecialist: Record<string, OfferedService[]>;
  defaultClientId?: string;
  initial?: {
    id: string;
    clientId: string;
    specialistId: string;
    serviceId: string;
    date: string;
    time: string;
    durationMinutes: number;
    notes: string;
  };
  defaultDate?: string;
  defaultTime?: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [conflicts, setConflicts] = useState<ConflictState>(null);
  const [recurrence, setRecurrence] = useState(false);
  const [weeks, setWeeks] = useState(4);

  const [clientId, setClientId] = useState(
    initial?.clientId ?? defaultClientId ?? clients[0]?.id ?? "",
  );
  const [clientSearch, setClientSearch] = useState("");
  const [searchedClients, setSearchedClients] = useState<DrawerClient[] | null>(null);
  const visibleClients = clientSearch.trim() && searchedClients ? searchedClients : clients;
  const [specialistId, setSpecialistId] = useState(initial?.specialistId ?? specialists[0]?.id ?? "");
  const [serviceId, setServiceId] = useState(initial?.serviceId ?? "");
  const [date, setDate] = useState(initial?.date ?? defaultDate ?? "");
  const [time, setTime] = useState(initial?.time ?? defaultTime ?? "10:00");
  const [durationMinutes, setDurationMinutes] = useState(initial?.durationMinutes ?? 60);
  const [notes, setNotes] = useState(initial?.notes ?? "");

  const offered = useMemo(
    () => offeredBySpecialist[specialistId] ?? [],
    [offeredBySpecialist, specialistId],
  );
  // The pick is user state; fall back to the specialist's first offered
  // service until the user chooses (avoids syncing state in an effect).
  const effectiveServiceId = offered.some((s) => s.serviceId === serviceId)
    ? serviceId
    : (offered[0]?.serviceId ?? "");
  const service = offered.find((s) => s.serviceId === effectiveServiceId) ?? offered[0];
  const client = visibleClients.find((c) => c.id === clientId) ?? clients.find((c) => c.id === clientId);

  useEffect(() => {
    if (mode !== "create") return;
    const q = clientSearch.trim();
    if (!q) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/clients/search?q=${encodeURIComponent(q)}`, {
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = (await res.json()) as { clients?: DrawerClient[] };
        if (Array.isArray(data.clients)) {
          setSearchedClients(data.clients);
          if (data.clients.length > 0 && !data.clients.some((c) => c.id === clientId)) {
            setClientId(data.clients[0]!.id);
          }
        }
      } catch {
        // Ignore aborted search requests.
      }
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [mode, clientSearch, clientId]);

  // Conflict preflight (specialist conflicts block; client conflicts warn).
  useEffect(() => {
    if (!clientId || !specialistId || !date || !time) return;
    const timer = setTimeout(async () => {
      const result = await checkAppointmentConflicts({
        clientId,
        specialistId,
        date,
        time,
        durationMinutes,
        excludeAppointmentId: initial?.id,
      });
      if (result.ok) setConflicts(result.data);
    }, 300);
    return () => clearTimeout(timer);
  }, [clientId, specialistId, date, time, durationMinutes, initial?.id]);

  const blocked = Boolean(conflicts?.specialistConflict);

  function onSpecialistChange(next: string) {
    setSpecialistId(next);
    const nextOffered = offeredBySpecialist[next] ?? [];
    if (nextOffered[0]) {
      setServiceId(nextOffered[0].serviceId);
      setDurationMinutes(nextOffered[0].durationMinutes);
    }
  }

  function onSubmit() {
    startTransition(async () => {
      setError(null);
      setWarning(null);
      if (mode === "create") {
        if (!service) {
          setError(ar.appointmentErrors.serviceNotOffered);
          return;
        }
        const result = await runWithTimeout(() =>
          createAppointment({
            clientId,
            specialistId,
            serviceId: service.serviceId,
            date,
            time,
            durationMinutes,
            recurrenceWeeks: recurrence ? weeks : 1,
            notes,
          }),
        );
        if (result.ok) {
          if (result.data.clientConflictWarning) {
            setWarning(result.data.clientConflictWarning);
            return;
          }
          showToast(ar.loading.savedSuccess, "success");
          router.push(hrefWithDate(closeHref, date));
          router.refresh();
        } else setError(result.error ?? ar.actionErrors.generic);
      } else if (mode === "edit" && initial) {
        const result = await runWithTimeout(() =>
          updateAppointment({ id: initial.id, date, time, durationMinutes, notes }),
        );
        if (result.ok) {
          showToast(ar.loading.savedSuccess, "success");
          router.push(closeHref);
          router.refresh();
        } else setError(result.error ?? ar.actionErrors.generic);
      } else if (mode === "reschedule" && initial) {
        const result = await runWithTimeout(() =>
          rescheduleAppointment({ id: initial.id, date, time }),
        );
        if (result.ok) {
          showToast(ar.loading.savedSuccess, "success");
          router.push(hrefWithDate(closeHref, date));
          router.refresh();
        } else setError(result.error ?? ar.actionErrors.generic);
      }
    });
  }

  const title = mode === "create" ? ar.calendar.newTitle : mode === "edit" ? ar.calendar.editTitle : ar.calendar.rescheduleTitle;
  const pricePiasters = service ? parseToPiasters(service.price) : 0;
  const discountPiasters = client ? parseToPiasters(client.defaultDiscount) : 0;
  const finalPiasters = pricePiasters - discountPiasters;

  return (
    <>
      <button
        type="button"
        aria-label={ar.shell.close}
        onClick={() => router.push(closeHref)}
        className="fixed inset-0 z-40 bg-ink/30"
      />
      <aside
        className="fixed inset-y-0 end-0 z-50 w-full max-w-lg flex flex-col bg-card shadow-2xl border-s border-line"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-4 border-b border-line">
          <h2 className="text-lg font-semibold text-ink">{title}</h2>
          <button
            type="button"
            onClick={() => router.push(closeHref)}
            aria-label={ar.shell.close}
            className="inline-flex w-10 h-10 items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 flex flex-col gap-5">
          {warning ? (
            <div className="flex gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" role="alert">
              <TriangleAlert className="w-5 h-5 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-semibold">{ar.calendar.clientConflictTitle}</p>
                <p className="mt-0.5">{warning}</p>
                <Button size="sm" className="mt-2" onClick={() => router.push(hrefWithDate(closeHref, date))}>
                  {ar.common.close}
                </Button>
              </div>
            </div>
          ) : null}

          {mode === "create" ? (
            <>
              <Field label={ar.calendar.client} htmlFor="appt-client" required>
                <div className="flex flex-col gap-2">
                  <Input
                    type="search"
                    value={clientSearch}
                    onChange={(e) => setClientSearch(e.target.value)}
                    placeholder={ar.clients.searchPlaceholder}
                    aria-label={ar.clients.searchPlaceholder}
                  />
                  <Select id="appt-client" value={clientId} onChange={(e) => setClientId(e.target.value)}>
                    {visibleClients.map((c) => (
                      <option key={c.id} value={c.id}>
                      {c.fullName} — {c.phone}
                      </option>
                    ))}
                  </Select>
                </div>
              </Field>
              {client ? (
                <div className="flex items-center gap-3 rounded-lg border border-line bg-subtle p-2.5">
                  <Avatar name={client.fullName} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-ink truncate">{client.fullName}</p>
                    <p className="text-xs text-muted">
                      <span dir="ltr">{client.phone}</span>
                      {discountPiasters > 0 ? <> · {ar.calendar.clientDiscount} {formatMoney(discountPiasters)}</> : null}
                    </p>
                  </div>
                </div>
              ) : null}
              <div className="grid grid-cols-2 gap-4">
                <Field label={ar.calendar.specialist} htmlFor="appt-specialist" required>
                  <Select id="appt-specialist" value={specialistId} onChange={(e) => onSpecialistChange(e.target.value)}>
                    {specialists.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label={ar.calendar.service} htmlFor="appt-service" required>
                  <Select
                    id="appt-service"
                    value={service?.serviceId ?? ""}
                    onChange={(e) => {
                      const next = offered.find((s) => s.serviceId === e.target.value);
                      setServiceId(e.target.value);
                      if (next) setDurationMinutes(next.durationMinutes);
                    }}
                  >
                    {offered.map((s) => (
                      <option key={s.serviceId} value={s.serviceId}>
                        {s.name} — {formatMoney(parseToPiasters(s.price))}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
            </>
          ) : null}

          <div className="grid grid-cols-2 gap-4">
            <Field label={ar.calendar.date} htmlFor="appt-date" required>
              <Input id="appt-date" type="date" dir="ltr" value={date} onChange={(e) => setDate(e.target.value)} className="text-start" />
            </Field>
            <Field label={ar.calendar.time} htmlFor="appt-time" required>
              <Input id="appt-time" type="time" dir="ltr" value={time} onChange={(e) => setTime(e.target.value)} className="text-start" />
            </Field>
          </div>

          {mode !== "reschedule" ? (
            <Field label={ar.calendar.duration} htmlFor="appt-duration">
              <Select
                id="appt-duration"
                value={String(durationMinutes)}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
              >
                {[30, 45, 60, 90].map((m) => (
                  <option key={m} value={m}>
                    {m} {ar.services.minutes}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}

          {conflicts?.specialistConflict ? (
            <div className="flex gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">
              <TriangleAlert className="w-5 h-5 shrink-0" aria-hidden="true" />
              <div className="flex-1">
                <p className="font-semibold">{ar.calendar.conflictTitle}</p>
                <p className="mt-0.5 leading-relaxed">
                  {conflicts.specialistConflict.clientName} ·{" "}
                  <span dir="ltr">
                    {conflicts.specialistConflict.startTime}–{conflicts.specialistConflict.endTime}
                  </span>
                </p>
                {conflicts.suggestions.length ? (
                  <div className="flex flex-wrap gap-3 mt-2">
                    {conflicts.suggestions.map((s) => (
                      <button key={s} type="button" className="text-sm font-semibold underline" onClick={() => setTime(s)}>
                        {ar.calendar.suggestion} <span dir="ltr">{s}</span>
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}

          {conflicts?.clientConflict && !conflicts.specialistConflict ? (
            <div className="flex gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" role="alert">
              <TriangleAlert className="w-5 h-5 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-semibold">{ar.calendar.clientConflictTitle}</p>
                <p className="mt-0.5">{ar.calendar.clientConflictText}</p>
              </div>
            </div>
          ) : null}

          {mode === "create" ? (
            <>
              <div className="rounded-xl border border-line p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-ink">{ar.calendar.weeklyRecurrence}</p>
                    <p className="text-xs text-muted">{ar.calendar.weeklyRecurrenceHint}</p>
                  </div>
                  <Switch checked={recurrence} onCheckedChange={setRecurrence} label={ar.calendar.weeklyRecurrence} />
                </div>
                {recurrence ? (
                  <div className="flex items-center gap-3">
                    <label className="text-sm text-muted" htmlFor="appt-weeks">
                      {ar.calendar.weeksCount}
                    </label>
                    <div className="w-24">
                      <Input
                        id="appt-weeks"
                        type="number"
                        min={1}
                        max={52}
                        dir="ltr"
                        value={weeks}
                        onChange={(e) => setWeeks(Math.max(1, Math.min(52, Number(e.target.value) || 1)))}
                        className="text-center h-10"
                      />
                    </div>
                  </div>
                ) : null}
              </div>

              <Field label={ar.calendar.notes} htmlFor="appt-notes">
                <Textarea id="appt-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={ar.calendar.notes} />
              </Field>

              <div className="rounded-xl bg-subtle border border-line p-4 text-sm flex flex-col gap-2">
                <p className="font-semibold text-ink mb-1">{ar.calendar.priceSummary}</p>
                <div className="flex justify-between">
                  <span className="text-muted">{ar.calendar.sessionPrice}</span>
                  <span>{formatMoney(pricePiasters)}</span>
                </div>
                {discountPiasters > 0 ? (
                  <div className="flex justify-between">
                    <span className="text-muted">{ar.calendar.clientDiscount}</span>
                    <span className="text-red-700">-{formatMoney(discountPiasters)}</span>
                  </div>
                ) : null}
                <div className="flex justify-between">
                  <span className="text-muted">{ar.calendar.netPrice}</span>
                  <span>{formatMoney(finalPiasters)}</span>
                </div>
                {recurrence ? (
                  <div className="flex justify-between border-t border-line pt-2 mt-1">
                    <span className="font-semibold text-ink">
                      {ar.calendar.totalForSessions} ({weeks} {ar.calendar.sessionsWord})
                    </span>
                    <span className="font-bold text-ink">{formatMoney(finalPiasters * weeks)}</span>
                  </div>
                ) : null}
              </div>
            </>
          ) : mode === "edit" ? (
            <Field label={ar.calendar.notes} htmlFor="appt-notes">
              <Textarea id="appt-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </Field>
          ) : null}

          {error ? (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          ) : null}
        </div>

        <div className="flex items-center gap-2 px-6 py-4 border-t border-line bg-subtle/60">
          <Button
            variant="primary"
            onClick={onSubmit}
            loading={isPending}
            loadingText={ar.loading.saving}
            disabled={blocked}
          >
            {mode === "create"
              ? recurrence
                ? `${ar.common.save} ${weeks} ${ar.calendar.saveAppointments}`
                : ar.calendar.saveAppointment
              : ar.common.save}
          </Button>
          <Button variant="ghost" onClick={() => router.push(closeHref)} disabled={isPending}>
            {ar.common.cancel}
          </Button>
          <SlowWaitNotice pending={isPending} className="ms-auto" />
        </div>
      </aside>
    </>
  );
}
