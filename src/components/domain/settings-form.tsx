"use client";

import { useState, useTransition } from "react";

import { showToast } from "@/components/domain/toast-provider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input, InputGroup, Select, Textarea } from "@/components/ui/input";
import { runWithTimeout } from "@/lib/action-timeout";
import { normalizeDigits } from "@/lib/digits";
import { ar } from "@/lib/i18n/ar";
import { renderWhatsAppTemplate } from "@/lib/whatsapp";
import { saveSettings } from "@/server/actions/followups";

const TEMPLATE_VARS = ["{client_name}", "{specialist_name}", "{last_session_date}", "{center_phone}"] as const;

function Section({
  title,
  hint,
  children,
}: {
  title: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <div className="grid gap-6 p-6 lg:grid-cols-[260px_1fr]">
        <div>
          <h2 className="font-semibold text-ink">{title}</h2>
          <p className="text-sm text-muted mt-1 leading-relaxed">{hint}</p>
        </div>
        <div className="flex flex-col gap-4">{children}</div>
      </div>
    </Card>
  );
}

export function SettingsForm({
  initialTemplate,
  initialDelayDays,
  initialCenterPhone,
}: {
  initialTemplate: string;
  initialDelayDays: number;
  initialCenterPhone: string;
}) {
  const [template, setTemplate] = useState(initialTemplate);
  const [delayDays, setDelayDays] = useState(String(initialDelayDays));
  const [centerPhone, setCenterPhone] = useState(initialCenterPhone);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [isPending, startTransition] = useTransition();

  const preview = renderWhatsAppTemplate(template, {
    client_name: "عمر",
    specialist_name: "أ. منى عادل",
    last_session_date: "16/12",
    center_phone: centerPhone || "01000001122",
  });

  function onSave() {
    startTransition(async () => {
      setError(null);
      setSaved(false);
      const result = await runWithTimeout(() =>
        saveSettings({
          whatsappTemplate: template,
          followupDelayDays: Number(delayDays),
          centerPhone,
        }),
      );
      if (result.ok) {
        setSaved(true);
        showToast(ar.settingsPage.saved, "success");
      } else {
        setError(result.error ?? ar.actionErrors.generic);
      }
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <Section title={ar.settingsPage.followupSection} hint={ar.settingsPage.followupSectionHint}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={ar.settingsPage.delayDays} htmlFor="set-delay" hint={ar.settingsPage.delayHint}>
            <InputGroup
              id="set-delay"
              type="text"
              inputMode="numeric"
              dir="ltr"
              noSpin
              value={delayDays}
              onChange={(e) => setDelayDays(normalizeDigits(e.target.value))}
              endAddon={ar.settingsPage.daysUnit}
            />
          </Field>
          <Field label={ar.settingsPage.weekStart} htmlFor="set-week-start">
            <Select id="set-week-start" value="6" disabled>
              <option value="6">{ar.settingsPage.saturday}</option>
            </Select>
          </Field>
        </div>
      </Section>

      <Section title={ar.settingsPage.whatsappSection} hint={ar.settingsPage.whatsappSectionHint}>
        <Field label={ar.settingsPage.templateLabel} htmlFor="set-template">
          <Textarea
            id="set-template"
            rows={4}
            value={template}
            onChange={(e) => setTemplate(e.target.value)}
          />
        </Field>
        <div className="flex flex-wrap gap-2">
          {TEMPLATE_VARS.map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setTemplate((prev) => `${prev} ${v}`)}
              className="rounded-md border border-line bg-subtle px-2 py-1 text-xs font-mono text-primary-700 hover:bg-primary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              dir="ltr"
            >
              {v}
            </button>
          ))}
        </div>
        <Field label={ar.settingsPage.centerPhone} htmlFor="set-center-phone">
          <Input
            id="set-center-phone"
            dir="ltr"
            inputMode="tel"
            value={centerPhone}
            onChange={(e) => setCenterPhone(normalizeDigits(e.target.value))}
          />
        </Field>
        <div className="rounded-xl bg-green-50 border border-green-200 p-3">
          <p className="text-xs text-green-800 font-medium mb-1">{ar.settingsPage.preview}</p>
          <p className="text-sm text-ink leading-relaxed">{preview}</p>
        </div>
      </Section>

      {error ? (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      ) : null}
      {saved ? (
        <p role="status" className="text-sm text-green-700">
          {ar.settingsPage.saved}
        </p>
      ) : null}

      <div>
        <Button
          variant="primary"
          onClick={onSave}
          loading={isPending}
          loadingText={ar.loading.saving}
        >
          {ar.settingsPage.saveSettings}
        </Button>
      </div>
    </div>
  );
}
