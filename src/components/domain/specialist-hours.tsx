"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { CardHead } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { ar } from "@/lib/i18n/ar";
import { saveSpecialistHours } from "@/server/actions/specialists";

export type DayInitial = {
  dayOfWeek: number;
  isDayOff: boolean;
  startTime: string | null;
  endTime: string | null;
};

// Display Saturday first, matching the approved design.
const DISPLAY_ORDER = [6, 0, 1, 2, 3, 4, 5];

export function SpecialistHoursForm({
  specialistId,
  days: initialDays,
}: {
  specialistId: string;
  days: DayInitial[];
}) {
  const router = useRouter();
  const byDay = new Map(initialDays.map((d) => [d.dayOfWeek, d]));
  const [days, setDays] = useState<DayInitial[]>(
    DISPLAY_ORDER.map(
      (dow) =>
        byDay.get(dow) ?? { dayOfWeek: dow, isDayOff: true, startTime: null, endTime: null },
    ),
  );
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [isPending, startTransition] = useTransition();

  function update(dow: number, patch: Partial<DayInitial>) {
    setDays((prev) => prev.map((d) => (d.dayOfWeek === dow ? { ...d, ...patch } : d)));
  }

  function onSave() {
    startTransition(async () => {
      setError(null);
      setSuccess(false);
      const result = await saveSpecialistHours({ specialistId, days });
      if (result.ok) {
        setSuccess(true);
        router.refresh();
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <>
      <CardHead
        title={ar.specialists.hoursTitle}
        actions={
          <Button variant="primary" onClick={onSave} disabled={isPending}>
            {ar.specialists.saveChanges}
          </Button>
        }
      />
      {error ? (
        <p role="alert" className="px-5 pb-3 text-sm text-red-700">
          {error}
        </p>
      ) : null}
      {success ? (
        <p role="status" className="px-5 pb-3 text-sm text-green-700">
          {ar.specialists.saveSuccess}
        </p>
      ) : null}
      <div className="px-5 pb-5 flex flex-col divide-y divide-line">
        {days.map((day) => (
          <div key={day.dayOfWeek} className="flex flex-wrap items-center gap-4 py-3">
            <span className="w-20 font-medium text-ink">{ar.weekDays[day.dayOfWeek]}</span>
            <Switch
              checked={!day.isDayOff}
              onCheckedChange={(v) =>
                update(day.dayOfWeek, {
                  isDayOff: !v,
                  startTime: v ? (day.startTime ?? "10:00") : null,
                  endTime: v ? (day.endTime ?? "16:00") : null,
                })
              }
              label={ar.weekDays[day.dayOfWeek]}
            />
            {day.isDayOff ? (
              <span className="text-sm text-muted">{ar.specialists.dayOff}</span>
            ) : (
              <div className="flex items-center gap-2">
                <Input
                  type="time"
                  dir="ltr"
                  aria-label={`${ar.weekDays[day.dayOfWeek]} - ${ar.common.time}`}
                  value={day.startTime ?? "10:00"}
                  onChange={(e) => update(day.dayOfWeek, { startTime: e.target.value })}
                  className="h-10 w-32"
                />
                <span className="text-muted">{ar.specialists.to}</span>
                <Input
                  type="time"
                  dir="ltr"
                  aria-label={`${ar.weekDays[day.dayOfWeek]} - ${ar.specialists.to}`}
                  value={day.endTime ?? "16:00"}
                  onChange={(e) => update(day.dayOfWeek, { endTime: e.target.value })}
                  className="h-10 w-32"
                />
              </div>
            )}
          </div>
        ))}
      </div>
    </>
  );
}
