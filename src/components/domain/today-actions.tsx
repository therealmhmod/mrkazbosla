"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { AttendanceDialog } from "@/components/domain/attendance-dialog";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { ar } from "@/lib/i18n/ar";
import { markNoShow } from "@/server/actions/billing";

export function TodayActions({
  appointmentId,
  priceDecimal,
  defaultDiscountDecimal,
  specialistShareDecimal,
  balancePiasters,
  isAssessmentService,
  serviceName,
}: {
  appointmentId: string;
  priceDecimal: string;
  defaultDiscountDecimal: string;
  specialistShareDecimal: string;
  balancePiasters: number;
  isAssessmentService: boolean;
  serviceName: string;
}) {
  const router = useRouter();
  const [attendOpen, setAttendOpen] = useState(false);
  const [noShowOpen, setNoShowOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function confirmNoShow() {
    startTransition(async () => {
      setError(null);
      const result = await markNoShow({ appointmentId });
      if (result.ok) {
        setNoShowOpen(false);
        router.refresh();
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <>
      <div className="flex items-center gap-1.5 justify-end">
        <Button variant="success" size="sm" onClick={() => setAttendOpen(true)}>
          {ar.statusLabels.attended}
        </Button>
        <Button variant="dangerSoft" size="sm" onClick={() => setNoShowOpen(true)}>
          {ar.billing.markNoShow}
        </Button>
      </div>

      {attendOpen ? (
        <AttendanceDialog
          appointmentId={appointmentId}
          priceDecimal={priceDecimal}
          defaultDiscountDecimal={defaultDiscountDecimal}
          specialistShareDecimal={specialistShareDecimal}
          balancePiasters={balancePiasters}
          isAssessmentService={isAssessmentService}
          serviceName={serviceName}
          onClose={() => setAttendOpen(false)}
        />
      ) : null}

      <Dialog
        open={noShowOpen}
        onClose={() => setNoShowOpen(false)}
        title={ar.billing.markNoShow}
        footer={
          <>
            <Button
              variant="danger"
              onClick={confirmNoShow}
              loading={isPending}
              loadingText={ar.loading.saving}
            >
              {ar.billing.markNoShow}
            </Button>
            <Button variant="ghost" onClick={() => setNoShowOpen(false)} disabled={isPending}>
              {ar.common.cancel}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <p className="text-sm leading-relaxed text-ink/90">{ar.billing.noShowConfirmText}</p>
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
