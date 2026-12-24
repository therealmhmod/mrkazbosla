"use client";

import { MessageCircle, Phone as PhoneIcon, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";

import { Avatar } from "@/components/domain/avatar";
import { Phone } from "@/components/domain/format";
import { showToast } from "@/components/domain/toast-provider";
import { DeleteFollowupButton } from "@/components/domain/void-and-delete-buttons";
import { Button } from "@/components/ui/button";
import { StatusChip } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/input";
import { runWithTimeout } from "@/lib/action-timeout";
import { ar } from "@/lib/i18n/ar";
import { cn } from "@/lib/utils";
import { normalizeEgyptianWhatsApp, renderWhatsAppTemplate } from "@/lib/whatsapp";
import { updateFollowup } from "@/server/actions/followups";

export type FollowupCardData = {
  id: string;
  clientId: string;
  clientName: string;
  clientPhone: string;
  caseSummary: string;
  specialistName: string | null;
  lastSessionDateLabel: string;
  status: string;
  note: string;
  dueDateLabel: string;
};

const STATUS_KEYS = ["pending", "done", "no_answer", "postponed"] as const;

export function FollowupCard({
  item,
  template,
  centerPhone,
}: {
  item: FollowupCardData;
  template: string;
  centerPhone: string;
}) {
  const router = useRouter();
  const [status, setStatus] = useState(item.status);
  const [note, setNote] = useState(item.note);
  const [waOpen, setWaOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [isPending, startTransition] = useTransition();

  const renderedTemplate = useMemo(
    () =>
      renderWhatsAppTemplate(template, {
        client_name: item.clientName.split(" ")[0] ?? item.clientName,
        specialist_name: item.specialistName ?? "",
        last_session_date: item.lastSessionDateLabel,
        center_phone: centerPhone,
      }),
    [template, item.clientName, item.specialistName, item.lastSessionDateLabel, centerPhone],
  );
  const [waText, setWaText] = useState(renderedTemplate);
  const normalized = normalizeEgyptianWhatsApp(item.clientPhone);
  const waHref = normalized ? `https://wa.me/${normalized}?text=${encodeURIComponent(waText)}` : null;
  const telHref = normalized ? `tel:+${normalized}` : `tel:${item.clientPhone.replace(/[^\d+]/g, "")}`;

  function save(patch: { status?: string; note?: string; channel?: string }) {
    const prevStatus = status;
    if (patch.status) setStatus(patch.status); // Optimistic UI update
    startTransition(async () => {
      setError(null);
      setSaved(false);
      const result = await runWithTimeout(() => updateFollowup({ id: item.id, ...patch }));
      if (result.ok) {
        setSaved(true);
        if (patch.status === "done") showToast(ar.followups.saved, "success");
        router.refresh();
      } else {
        if (patch.status) setStatus(prevStatus); // Rollback on error
        setError(result.error ?? ar.actionErrors.generic);
      }
    });
  }

  return (
    <Card>
      <div
        aria-busy={isPending || undefined}
        className={cn(
          "p-5 flex flex-col gap-4 transition-opacity",
          status === "done" && "bg-subtle/50",
          isPending && "opacity-75",
        )}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Avatar name={item.clientName} />
            <div className="min-w-0">
              <a
                href={`/clients/${item.clientId}`}
                className="font-semibold text-ink hover:text-primary-700"
              >
                {item.clientName}
              </a>
              <p className="text-xs text-muted truncate">
                {ar.followups.lastSession} <span dir="ltr">{item.lastSessionDateLabel}</span>
                {item.specialistName ? <> · {item.specialistName}</> : null}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <StatusChip
              statusKey={status}
              label={ar.statusLabels[status as keyof typeof ar.statusLabels] ?? status}
            />
            <DeleteFollowupButton followupId={item.id} />
          </div>
        </div>

        <p className="text-sm text-muted">
          {ar.followups.dueOn}: <span dir="ltr">{item.dueDateLabel}</span>
        </p>

        {item.caseSummary ? (
          <p className="text-sm leading-relaxed text-ink/90 rounded-lg bg-subtle px-3 py-2">
            {item.caseSummary}
          </p>
        ) : null}

        <div className="relative flex flex-wrap items-center gap-2">
          <a
            href={telHref}
            onClick={() => save({ channel: "call" })}
            className="inline-flex items-center gap-2 h-10 px-3 rounded-lg border border-line text-sm font-medium hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <PhoneIcon className="w-4 h-4 text-primary-700" aria-hidden="true" />
            <Phone value={item.clientPhone} />
          </a>

          <button
            type="button"
            onClick={() => {
              setWaOpen((v) => !v);
              if (!waOpen) save({ channel: "whatsapp" });
            }}
            aria-expanded={waOpen}
            className="inline-flex items-center gap-2 h-10 px-3 rounded-lg border border-line text-sm font-medium hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <MessageCircle className="w-4 h-4 text-green-700" aria-hidden="true" />
            {ar.followups.whatsapp}
          </button>

          <label className="inline-flex items-center gap-2 text-sm text-muted">
            {ar.followups.statusLabel}
            <Select
              aria-label={ar.followups.statusLabel}
              value={status}
              onChange={(e) => save({ status: e.target.value })}
              className="h-10 w-36"
            >
              {STATUS_KEYS.map((key) => (
                <option key={key} value={key}>
                  {key === "no_answer" ? ar.followups.filters.noanswer : ar.followups.filters[key]}
                </option>
              ))}
            </Select>
          </label>

          {waOpen ? (
            <div
              className="absolute z-30 top-12 inset-x-0 sm:inset-x-auto sm:start-0 w-full sm:w-80 rounded-xl border border-line bg-card shadow-xl p-4 flex flex-col gap-3"
              role="dialog"
              aria-label={ar.followups.whatsappTitle}
            >
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-ink">{ar.followups.whatsappTitle}</p>
                <button
                  type="button"
                  onClick={() => setWaOpen(false)}
                  aria-label={ar.shell.close}
                  className="text-sm text-muted hover:text-ink"
                >
                  {ar.common.close}
                </button>
              </div>
              <Textarea
                aria-label={ar.followups.whatsappTitle}
                rows={5}
                value={waText}
                onChange={(e) => setWaText(e.target.value)}
              />
              <p className="text-xs text-muted">{ar.followups.whatsappFromTemplate}</p>
              {waHref ? (
                <a
                  href={waHref}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-2 h-10 rounded-lg bg-green-700 text-white text-sm font-medium hover:bg-green-800"
                >
                  <Send className="w-4 h-4" aria-hidden="true" />
                  {ar.followups.openWhatsApp}
                </a>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          <Input
            aria-label={ar.followups.notePlaceholder}
            placeholder={ar.followups.notePlaceholder}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="h-10 flex-1"
          />
          <Button
            size="sm"
            variant="outline"
            loading={isPending}
            loadingText={ar.loading.saving}
            onClick={() => save({ note })}
          >
            {ar.common.save}
          </Button>
          {status !== "done" ? (
            <Button
              size="sm"
              variant="success"
              loading={isPending}
              loadingText={ar.loading.saving}
              onClick={() => save({ status: "done", note })}
            >
              {ar.followups.markDone}
            </Button>
          ) : null}
        </div>

        {error ? (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        ) : saved ? (
          <p role="status" className="text-sm text-green-700">
            {ar.followups.saved}
          </p>
        ) : null}
      </div>
    </Card>
  );
}
