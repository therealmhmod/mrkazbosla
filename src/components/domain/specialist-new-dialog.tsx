"use client";

import { UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { ar } from "@/lib/i18n/ar";

import { SpecialistForm } from "./specialist-form";

export function NewSpecialistButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        variant="primary"
        onClick={() => setOpen(true)}
      >
        <UserPlus className="w-4 h-4" aria-hidden="true" />
        {ar.specialists.newSpecialist}
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={ar.specialists.createSpecialist}>
        <SpecialistForm
          onSaved={(id) => {
            setOpen(false);
            router.push(`/specialists/${id}`);
            router.refresh();
          }}
        />
      </Dialog>
    </>
  );
}
