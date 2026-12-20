"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { ar } from "@/lib/i18n/ar";
import { cn } from "@/lib/utils";
import { saveSpecialist } from "@/server/actions/specialists";

export const SPECIALIST_COLORS = ["#9A7208", "#2563EB", "#B45309", "#9F1239", "#57534E"] as const;

export type SpecialistFormValues = {
  name: string;
  specialty: string;
  phone: string;
  email: string;
  color: string;
  active: boolean;
};

export function SpecialistForm({
  initial,
  onSaved,
}: {
  initial?: { id: string } & SpecialistFormValues;
  onSaved?: (id: string) => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const {
    register,
    handleSubmit,
    setValue,
    setError,
    control,
    formState: { errors },
  } = useForm<SpecialistFormValues>({
    defaultValues: initial ?? {
      name: "",
      specialty: "",
      phone: "",
      email: "",
      color: SPECIALIST_COLORS[0],
      active: true,
    },
  });
  const color = useWatch({ control, name: "color" });
  const active = useWatch({ control, name: "active" });

  function onSubmit(values: SpecialistFormValues) {
    startTransition(async () => {
      const result = await saveSpecialist({ ...values, id: initial?.id });
      if (result.ok) {
        if (onSaved) onSaved(result.data.id);
        else {
          router.push(`/specialists/${result.data.id}`);
          router.refresh();
        }
      } else if (result.fieldErrors) {
        for (const [field, message] of Object.entries(result.fieldErrors)) {
          if (field in values) setError(field as keyof SpecialistFormValues, { message });
        }
      }
    });
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4 sm:grid-cols-2" noValidate>
      <Field label={ar.specialists.name} htmlFor="spec-name" required error={errors.name?.message}>
        <Input id="spec-name" {...register("name", { required: true })} />
      </Field>
      <Field label={ar.specialists.specialty} htmlFor="spec-specialty" error={errors.specialty?.message}>
        <Input id="spec-specialty" {...register("specialty")} />
      </Field>
      <Field label={ar.specialists.phone} htmlFor="spec-phone" error={errors.phone?.message}>
        <Input id="spec-phone" dir="ltr" inputMode="tel" {...register("phone")} className="text-start" />
      </Field>
      <Field label={ar.specialists.email} htmlFor="spec-email" error={errors.email?.message}>
        <Input id="spec-email" dir="ltr" type="email" {...register("email")} className="text-start" />
      </Field>
      <Field label={ar.specialists.color}>
        <div className="flex gap-2" role="radiogroup" aria-label={ar.specialists.color}>
          {SPECIALIST_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={color === c}
              aria-label={c}
              onClick={() => setValue("color", c)}
              className={cn("w-9 h-9 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60", color === c && "ring-2 ring-offset-2 ring-ink")}
              style={{ background: c }}
            />
          ))}
        </div>
      </Field>
      <div className="flex items-end justify-between rounded-xl border border-line p-3">
        <span className="text-sm font-medium">{ar.specialists.active}</span>
        <Switch checked={active} onCheckedChange={(v) => setValue("active", v)} label={ar.specialists.active} />
      </div>
      <div className="sm:col-span-2 flex gap-2">
        <Button type="submit" variant="primary" disabled={isPending}>
          {ar.common.save}
        </Button>
      </div>
    </form>
  );
}
