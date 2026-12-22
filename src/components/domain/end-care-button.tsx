"use client";

import { useRouter } from "next/navigation";

import { ar } from "@/lib/i18n/ar";
import { endCareWithSpecialist } from "@/server/actions/assessments";

import { ConfirmButton } from "./confirm-dialog";

export function EndCareButton({ clientId, specialistId }: { clientId: string; specialistId: string }) {
  const router = useRouter();
  return (
    <ConfirmButton
      label={ar.profile.endCare}
      title={ar.profile.endCareTitle}
      text={ar.profile.endCareText}
      confirmLabel={ar.profile.endCare}
      onConfirm={async () => {
        const result = await endCareWithSpecialist({ clientId, specialistId });
        if (!result.ok) throw new Error(result.error);
        router.refresh();
      }}
    />
  );
}
