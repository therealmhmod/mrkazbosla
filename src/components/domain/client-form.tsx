"use client";

import { Shield, User, Phone as PhoneIcon, NotebookPen, Link2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition, type ReactNode } from "react";
import { useForm, useWatch } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { ar } from "@/lib/i18n/ar";
import { piastersToDecimalString, parseToPiasters } from "@/lib/money";
import { cn } from "@/lib/utils";
import { saveClient } from "@/server/actions/clients";

export type ClientFormValues = {
  fullName: string;
  phone: string;
  secondPhone: string;
  whatsappPhone: string;
  dateOfBirth: string;
  gender: "male" | "female";
  isChild: boolean;
  guardianName: string;
  guardianRelation: string;
  guardianPhone: string;
  guardianSecondPhone: string;
  caseSummary: string;
  referralSource: string;
  defaultDiscount: string;
  discountReason: string;
  status: "new" | "active" | "inactive";
};

export type RelatedClientOption = { id: string; fullName: string; phone: string };
export type RelatedInitial = { clientId: string; relationType: string };

function Section({
  title,
  hint,
  icon,
  children,
}: {
  title: string;
  hint: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card>
      <div className="grid gap-6 p-6 lg:grid-cols-[240px_1fr]">
        <div>
          <div className="flex items-center gap-2 text-ink">
            <span className="text-primary">{icon}</span>
            <h2 className="font-semibold">{title}</h2>
          </div>
          <p className="text-sm text-muted mt-1 leading-relaxed">{hint}</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">{children}</div>
      </div>
    </Card>
  );
}

function ageYears(dob: string): number | null {
  if (!dob) return null;
  const birth = new Date(`${dob}T12:00:00Z`);
  if (Number.isNaN(birth.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  const m = now.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) age -= 1;
  return age;
}

export function ClientForm({
  initial,
  clientId,
  clientOptions,
  initialRelated,
}: {
  initial?: Partial<ClientFormValues>;
  clientId?: string;
  clientOptions: RelatedClientOption[];
  initialRelated: RelatedInitial[];
}) {
  const router = useRouter();
  const [related, setRelated] = useState<RelatedInitial[]>(initialRelated);
  const [relatedPick, setRelatedPick] = useState("");
  const [relationType, setRelationType] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const { register, handleSubmit, setValue, setError, control, formState: { errors } } =
    useForm<ClientFormValues>({
      defaultValues: {
        fullName: "",
        phone: "",
        secondPhone: "",
        whatsappPhone: "",
        gender: "male",
        isChild: false,
        guardianName: "",
        guardianRelation: "",
        guardianPhone: "",
        guardianSecondPhone: "",
        caseSummary: "",
        referralSource: "",
        discountReason: "",
        status: "new",
        ...initial,
        dateOfBirth: initial?.dateOfBirth ?? "",
        defaultDiscount: initial?.defaultDiscount
          ? piastersToDecimalString(parseToPiasters(initial.defaultDiscount))
          : "0",
      },
    });

  const dob = useWatch({ control, name: "dateOfBirth" });
  const isChild = useWatch({ control, name: "isChild" });
  const age = useMemo(() => ageYears(dob), [dob]);

  function onDobChange(value: string) {
    setValue("dateOfBirth", value);
    const computed = ageYears(value);
    if (computed !== null) setValue("isChild", computed < 18);
  }

  function addRelated() {
    if (!relatedPick || related.some((r) => r.clientId === relatedPick)) return;
    setRelated((prev) => [...prev, { clientId: relatedPick, relationType }]);
    setRelatedPick("");
    setRelationType("");
  }

  function onSubmit(values: ClientFormValues) {
    startTransition(async () => {
      setFormError(null);
      const result = await saveClient({
        ...values,
        id: clientId,
        dateOfBirth: values.dateOfBirth || null,
        guardianName: values.isChild ? values.guardianName || null : null,
        guardianRelation: values.isChild ? values.guardianRelation || null : null,
        guardianPhone: values.isChild ? values.guardianPhone || null : null,
        guardianSecondPhone: values.isChild ? values.guardianSecondPhone || null : null,
        related,
      });
      if (result.ok) {
        router.push("/clients");
        router.refresh();
      } else {
        setFormError(result.error);
        if (result.fieldErrors) {
          for (const [field, message] of Object.entries(result.fieldErrors)) {
            const top = field.split(".")[0];
            if (top in values) setError(top as keyof ClientFormValues, { message });
          }
        }
      }
    });
  }

  const optionName = (id: string) =>
    clientOptions.find((c) => c.id === id)?.fullName ?? id;

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-6" noValidate>
      <Section
        title={ar.clients.basicSection}
        hint={ar.clients.basicSectionHint}
        icon={<User className="w-5 h-5" aria-hidden="true" />}
      >
        <Field label={ar.clients.fullName} htmlFor="client-fullName" required error={errors.fullName?.message} className="sm:col-span-2">
          <Input id="client-fullName" {...register("fullName", { required: true })} aria-invalid={Boolean(errors.fullName)} />
        </Field>
        <Field
          label={ar.clients.dateOfBirth}
          htmlFor="client-dateOfBirth"
          error={errors.dateOfBirth?.message}
          hint={age !== null ? `${ar.clients.ageHint}: ${age} ${ar.clients.years}` : undefined}
        >
          <Input
            id="client-dateOfBirth"
            type="date"
            dir="ltr"
            value={dob}
            onChange={(e) => onDobChange(e.target.value)}
            className="text-start"
          />
        </Field>
        <Field label={ar.clients.gender} htmlFor="client-gender">
          <Select id="client-gender" {...register("gender")}>
            <option value="male">{ar.clients.male}</option>
            <option value="female">{ar.clients.female}</option>
          </Select>
        </Field>
        <div className="sm:col-span-2 flex items-center justify-between rounded-xl border border-line bg-subtle p-4">
          <div>
            <p className="text-sm font-medium text-ink">{ar.clients.isChild}</p>
            <p className="text-xs text-muted mt-0.5">{ar.clients.isChildHint}</p>
          </div>
          <Switch checked={isChild} onCheckedChange={(v) => setValue("isChild", v)} label={ar.clients.isChild} />
        </div>
        <Field label={ar.common.status} htmlFor="client-status">
          <Select id="client-status" {...register("status")}>
            <option value="new">{ar.statusLabels.new}</option>
            <option value="active">{ar.statusLabels.active}</option>
            <option value="inactive">{ar.statusLabels.inactive}</option>
          </Select>
        </Field>
      </Section>

      <Section
        title={ar.clients.contactSection}
        hint={ar.clients.contactSectionHint}
        icon={<PhoneIcon className="w-5 h-5" aria-hidden="true" />}
      >
        <Field label={ar.clients.phone} htmlFor="client-phone" required error={errors.phone?.message}>
          <Input id="client-phone" dir="ltr" inputMode="tel" {...register("phone", { required: true })} aria-invalid={Boolean(errors.phone)} className="text-start" />
        </Field>
        <Field label={ar.clients.whatsappPhone} htmlFor="client-whatsappPhone" hint={ar.clients.whatsappSameHint} error={errors.whatsappPhone?.message}>
          <Input id="client-whatsappPhone" dir="ltr" inputMode="tel" {...register("whatsappPhone")} className="text-start" />
        </Field>
        <Field label={ar.clients.secondPhone} htmlFor="client-secondPhone" error={errors.secondPhone?.message}>
          <Input id="client-secondPhone" dir="ltr" inputMode="tel" {...register("secondPhone")} className="text-start" />
        </Field>
      </Section>

      {isChild ? (
        <Section
          title={ar.clients.guardianSection}
          hint={ar.clients.guardianSectionHint}
          icon={<Shield className="w-5 h-5" aria-hidden="true" />}
        >
          <Field label={ar.clients.guardianName} htmlFor="client-guardianName" required error={errors.guardianName?.message}>
            <Input id="client-guardianName" {...register("guardianName")} aria-invalid={Boolean(errors.guardianName)} />
          </Field>
          <Field label={ar.clients.guardianRelation} htmlFor="client-guardianRelation">
            <Input id="client-guardianRelation" {...register("guardianRelation")} />
          </Field>
          <Field label={ar.clients.guardianPhone} htmlFor="client-guardianPhone" required error={errors.guardianPhone?.message}>
            <Input id="client-guardianPhone" dir="ltr" inputMode="tel" {...register("guardianPhone")} className="text-start" />
          </Field>
          <Field label={ar.clients.guardianSecondPhone} htmlFor="client-guardianSecondPhone">
            <Input id="client-guardianSecondPhone" dir="ltr" inputMode="tel" {...register("guardianSecondPhone")} className="text-start" />
          </Field>
        </Section>
      ) : null}

      <Section
        title={ar.clients.caseSection}
        hint={ar.clients.caseSectionHint}
        icon={<NotebookPen className="w-5 h-5" aria-hidden="true" />}
      >
        <Field label={ar.clients.caseSummary} htmlFor="client-caseSummary" className="sm:col-span-2">
          <Textarea id="client-caseSummary" rows={5} {...register("caseSummary")} />
        </Field>
        <Field label={ar.clients.referralSource} htmlFor="client-referralSource">
          <Input id="client-referralSource" {...register("referralSource")} />
        </Field>
      </Section>

      <Section
        title={ar.clients.discountSection}
        hint={ar.clients.discountSectionHint}
        icon={<Link2 className="w-5 h-5" aria-hidden="true" />}
      >
        <Field label={ar.clients.defaultDiscount} htmlFor="client-defaultDiscount" error={errors.defaultDiscount?.message}>
          <div className="relative">
            <Input id="client-defaultDiscount" dir="ltr" inputMode="decimal" {...register("defaultDiscount")} className="text-start pe-12" />
            <span className="absolute end-3 top-1/2 -translate-y-1/2 text-sm text-muted">{ar.services.amountUnit}</span>
          </div>
        </Field>
        <Field label={ar.clients.discountReason} htmlFor="client-discountReason">
          <Input id="client-discountReason" {...register("discountReason")} />
        </Field>
        <Field label={ar.clients.relatedClients} htmlFor="related-pick" hint={ar.clients.relatedHint} className="sm:col-span-2">
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line p-2">
              {related.map((rel) => (
                <span
                  key={rel.clientId}
                  className="inline-flex items-center gap-1.5 rounded-md bg-primary-50 px-2 py-1 text-sm text-primary-700"
                >
                  {optionName(rel.clientId)}
                  {rel.relationType ? ` — ${rel.relationType}` : ""}
                  <button
                    type="button"
                    aria-label={ar.common.cancel}
                    onClick={() => setRelated((prev) => prev.filter((r) => r.clientId !== rel.clientId))}
                    className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </span>
              ))}
              <select
                id="related-pick"
                aria-label={ar.clients.relatedClients}
                value={relatedPick}
                onChange={(e) => setRelatedPick(e.target.value)}
                className="flex-1 min-w-40 h-9 rounded-md bg-transparent text-sm focus:outline-none focus:ring-2 focus:ring-primary/25"
              >
                <option value="">{ar.clients.relatedClients}</option>
                {clientOptions
                  .filter((c) => c.id !== clientId && !related.some((r) => r.clientId === c.id))
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName}
                    </option>
                  ))}
              </select>
              <Input
                aria-label={ar.clients.relationType}
                placeholder={ar.clients.relationType}
                value={relationType}
                onChange={(e) => setRelationType(e.target.value)}
                className="h-9 w-36"
              />
              <Button type="button" size="sm" variant="outline" onClick={addRelated} disabled={!relatedPick}>
                {ar.clients.addRelated}
              </Button>
            </div>
          </div>
        </Field>
      </Section>

      {formError ? (
        <p role="alert" className="text-sm text-red-700">
          {formError}
        </p>
      ) : null}

      <div className="flex items-center gap-3">
        <Button type="submit" variant="primary" size="lg" disabled={isPending} className={cn(isPending && "opacity-60")}>
          {ar.clients.saveClient}
        </Button>
        <Button
          variant="outline"
          size="lg"
          onClick={() => router.push("/clients")}
        >
          {ar.clients.cancel}
        </Button>
      </div>
    </form>
  );
}
