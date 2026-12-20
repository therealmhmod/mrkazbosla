"use client";

import { useRouter } from "next/navigation";

import { ar } from "@/lib/i18n/ar";
import { archiveClient } from "@/server/actions/clients";

import { ConfirmButton } from "./confirm-dialog";

export function ArchiveClientButton({ id }: { id: string }) {
  const router = useRouter();
  return (
    <ConfirmButton
      label={ar.clients.archive}
      title={ar.clients.archiveConfirmTitle}
      text={ar.clients.archiveConfirmText}
      confirmLabel={ar.clients.archive}
      onConfirm={async () => {
        const result = await archiveClient({ id });
        if (!result.ok) throw new Error(result.error);
        router.push("/clients");
        router.refresh();
      }}
    />
  );
}
