"use client";

import { useRouter } from "next/navigation";

import { ar } from "@/lib/i18n/ar";
import { archiveSpecialist } from "@/server/actions/specialists";

import { ConfirmButton } from "./confirm-dialog";

export function ArchiveSpecialistButton({ id }: { id: string }) {
  const router = useRouter();
  return (
    <ConfirmButton
      label={ar.specialists.archive}
      title={ar.specialists.archiveConfirmTitle}
      text={ar.specialists.archiveConfirmText}
      confirmLabel={ar.specialists.archive}
      onConfirm={async () => {
        const result = await archiveSpecialist({ id });
        if (!result.ok) throw new Error(result.error);
        router.push("/specialists");
        router.refresh();
      }}
    />
  );
}
