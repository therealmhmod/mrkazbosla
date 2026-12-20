"use client";

import { Pencil, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { ar } from "@/lib/i18n/ar";
import { parseToPiasters, piastersToDecimalString } from "@/lib/money";
import { saveService } from "@/server/actions/services";

type ServiceFormValues = {
  name: string;
  category: string;
  price: string;
  durationMinutes: number;
  isAssessment: boolean;
  active: boolean;
};

export function ServiceFormDialog({
  initial,
}: {
  initial?: {
    id: string;
    name: string;
    category: string;
    price: string;
    durationMinutes: number;
    isAssessment: boolean;
    active: boolean;
  };
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const { register, handleSubmit, setValue, setError, control } = useForm<ServiceFormValues>({
    defaultValues: initial
      ? {
          name: initial.name,
          category: initial.category,
          price: piastersToDecimalString(parseToPiasters(initial.price)),
          durationMinutes: initial.durationMinutes,
          isAssessment: initial.isAssessment,
          active: initial.active,
        }
      : { name: "", category: ar.services.categories[0], price: "", durationMinutes: 60, isAssessment: false, active: true },
  });

  const isAssessment = useWatch({ control, name: "isAssessment" });
  const active = useWatch({ control, name: "active" });

  function onSubmit(values: ServiceFormValues) {
    startTransition(async () => {
      setFormError(null);
      const result = await saveService({ ...values, id: initial?.id, durationMinutes: Number(values.durationMinutes) });
      if (result.ok) {
        setOpen(false);
        setSuccess(ar.services.saveSuccess);
        router.refresh();
      } else {
        setFormError(result.error);
        if (result.fieldErrors) {
          for (const [field, message] of Object.entries(result.fieldErrors)) {
            if (field in values) setError(field as keyof ServiceFormValues, { message });
          }
        }
      }
    });
  }

  const editing = Boolean(initial);

  return (
    <>
      {editing ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={ar.common.edit}
          className="inline-flex w-10 h-10 items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          <Pencil className="w-4 h-4" aria-hidden="true" />
        </button>
      ) : (
        <Button variant="primary" onClick={() => setOpen(true)}>
          <Plus className="w-4 h-4" aria-hidden="true" />
          {ar.services.newService}
        </Button>
      )}
      {success ? (
        <span role="status" className="sr-only">
          {success}
        </span>
      ) : null}
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? ar.services.editService : ar.services.createService}
        footer={
          <>
            <Button variant="primary" disabled={isPending} onClick={handleSubmit(onSubmit)}>
              {ar.common.save}
            </Button>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {ar.common.cancel}
            </Button>
          </>
        }
      >
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={handleSubmit(onSubmit)}
          noValidate
        >
          <Field label={ar.services.serviceName} htmlFor="service-name" required className="sm:col-span-2">
            <Input id="service-name" {...register("name", { required: true })} />
          </Field>
          <Field label={ar.services.category} htmlFor="service-category">
            <Select id="service-category" {...register("category")}>
              {ar.services.categories.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={ar.services.duration} htmlFor="service-duration">
            <Select id="service-duration" {...register("durationMinutes")}>
              {[30, 45, 60, 90].map((minutes) => (
                <option key={minutes} value={minutes}>
                  {minutes} {ar.services.minutes}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={ar.services.price} htmlFor="service-price" required>
            <div className="relative">
              <Input id="service-price" dir="ltr" inputMode="decimal" {...register("price", { required: true })} className="pe-12 text-start" />
              <span className="absolute end-3 top-1/2 -translate-y-1/2 text-sm text-muted">{ar.services.amountUnit}</span>
            </div>
          </Field>
          <div className="flex items-center justify-between rounded-xl border border-line p-4">
            <div>
              <p className="text-sm font-medium text-ink">{ar.services.isAssessment}</p>
              <p className="text-xs text-muted mt-0.5">{ar.services.isAssessmentHint}</p>
            </div>
            <Switch
              checked={isAssessment}
              onCheckedChange={(v) => setValue("isAssessment", v)}
              label={ar.services.isAssessment}
            />
          </div>
          <div className="flex items-center justify-between rounded-xl border border-line p-4">
            <p className="text-sm font-medium text-ink">{ar.services.active}</p>
            <Switch checked={active} onCheckedChange={(v) => setValue("active", v)} label={ar.services.active} />
          </div>
          {formError ? (
            <p role="alert" className="text-sm text-red-700 sm:col-span-2">
              {formError}
            </p>
          ) : null}
        </form>
      </Dialog>
    </>
  );
}
