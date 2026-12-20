"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Switch } from "@/components/ui/switch";
import { ar } from "@/lib/i18n/ar";
import { archiveService, setServiceActive } from "@/server/actions/services";

import { ConfirmButton } from "./confirm-dialog";

export function ServiceActiveToggle({ id, name, active }: { id: string; name: string; active: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [value, setValue] = useState(active);

  function onChange(next: boolean) {
    setValue(next);
    startTransition(async () => {
      const result = await setServiceActive({ id, active: next });
      if (result.ok) router.refresh();
      else setValue(!next);
    });
  }

  return (
    <Switch
      checked={value}
      onCheckedChange={onChange}
      label={`${ar.services.active}: ${name}`}
      disabled={pending}
    />
  );
}

export function ArchiveServiceButton({ id }: { id: string }) {
  const router = useRouter();
  return (
    <ConfirmButton
      label={ar.services.archive}
      title={ar.services.archiveConfirmTitle}
      text={ar.services.archiveConfirmText}
      confirmLabel={ar.services.archive}
      onConfirm={async () => {
        const result = await archiveService({ id });
        if (!result.ok) throw new Error(result.error);
        router.refresh();
      }}
    >
      {ar.services.archive}
    </ConfirmButton>
  );
}
