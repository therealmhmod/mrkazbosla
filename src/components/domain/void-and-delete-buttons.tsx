"use client";

import { Ban, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";

import { showToast } from "@/components/domain/toast-provider";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { runWithTimeout } from "@/lib/action-timeout";
import { ar } from "@/lib/i18n/ar";
import {
  deleteAssessmentFileAction,
  deleteAssessmentReportAction,
  deleteFollowupAction,
  voidPaymentAction,
  voidPayoutAction,
} from "@/server/actions/lifecycle";

export function VoidPaymentButton({ paymentId }: { paymentId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const submittingRef = useRef(false);

  function submit() {
    if (submittingRef.current) return;
    if (reason.trim().length < 2) {
      setError(ar.lifecycle.errors.reasonRequired);
      return;
    }
    submittingRef.current = true;
    startTransition(async () => {
      setError(null);
      try {
        const res = await runWithTimeout(() =>
          voidPaymentAction({ id: paymentId, reason: reason.trim() }),
        );
        if (res.ok) {
          setOpen(false);
          setReason("");
          showToast(ar.lifecycle.toasts.voidedPayment, "success");
          router.refresh();
        } else {
          setError(res.error);
        }
      } finally {
        submittingRef.current = false;
      }
    });
  }

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        className="text-red-700 hover:bg-red-50"
        onClick={() => {
          setError(null);
          setReason("");
          setOpen(true);
        }}
      >
        <Ban className="w-3.5 h-3.5" aria-hidden="true" />
        {ar.lifecycle.actions.voidPayment}
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={ar.lifecycle.confirmTitles.voidPayment}
        footer={
          <>
            <Button
              variant="danger"
              loading={isPending}
              loadingText={ar.loading.saving}
              onClick={submit}
            >
              {ar.lifecycle.actions.voidPayment}
            </Button>
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={isPending}>
              {ar.common.cancel}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3 text-sm">
          <p className="text-ink/85 leading-relaxed">{ar.lifecycle.confirmDescriptions.voidPayment}</p>
          <Field label={ar.lifecycle.reasonRequiredLabel} htmlFor={`void-pay-${paymentId}`} required>
            <Input
              id={`void-pay-${paymentId}`}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={ar.lifecycle.reasonPlaceholder}
            />
          </Field>
          {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : null}
        </div>
      </Dialog>
    </>
  );
}

export function VoidPayoutButton({ payoutId }: { payoutId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const submittingRef = useRef(false);

  function submit() {
    if (submittingRef.current) return;
    if (reason.trim().length < 2) {
      setError(ar.lifecycle.errors.reasonRequired);
      return;
    }
    submittingRef.current = true;
    startTransition(async () => {
      setError(null);
      try {
        const res = await runWithTimeout(() =>
          voidPayoutAction({ id: payoutId, reason: reason.trim() }),
        );
        if (res.ok) {
          setOpen(false);
          setReason("");
          showToast(ar.lifecycle.toasts.voidedPayout, "success");
          router.refresh();
        } else {
          setError(res.error);
        }
      } finally {
        submittingRef.current = false;
      }
    });
  }

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        className="text-red-700 hover:bg-red-50 no-print"
        onClick={() => {
          setError(null);
          setReason("");
          setOpen(true);
        }}
      >
        <Ban className="w-3.5 h-3.5" aria-hidden="true" />
        {ar.lifecycle.actions.voidPayout}
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={ar.lifecycle.confirmTitles.voidPayout}
        footer={
          <>
            <Button
              variant="danger"
              loading={isPending}
              loadingText={ar.loading.saving}
              onClick={submit}
            >
              {ar.lifecycle.actions.voidPayout}
            </Button>
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={isPending}>
              {ar.common.cancel}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3 text-sm">
          <p className="text-ink/85 leading-relaxed">{ar.lifecycle.confirmDescriptions.voidPayout}</p>
          <Field label={ar.lifecycle.reasonRequiredLabel} htmlFor={`void-payout-${payoutId}`} required>
            <Input
              id={`void-payout-${payoutId}`}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={ar.lifecycle.reasonPlaceholder}
            />
          </Field>
          {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : null}
        </div>
      </Dialog>
    </>
  );
}

export function DeleteAssessmentReportButton({ reportId }: { reportId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        className="text-red-700 hover:bg-red-50"
        onClick={() => setOpen(true)}
      >
        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
        {ar.lifecycle.actions.deleteAssessment}
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={ar.lifecycle.confirmTitles.deleteAssessment}
        footer={
          <>
            <Button
              variant="danger"
              loading={isPending}
              loadingText={ar.loading.saving}
              onClick={() =>
                startTransition(async () => {
                  setError(null);
                  const res = await runWithTimeout(() =>
                    deleteAssessmentReportAction({ id: reportId }),
                  );
                  if (res.ok) {
                    setOpen(false);
                    showToast(ar.lifecycle.toasts.deletedAssessment, "success");
                    router.refresh();
                  } else {
                    setError(res.error);
                  }
                })
              }
            >
              {ar.lifecycle.actions.deleteAssessment}
            </Button>
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={isPending}>
              {ar.common.cancel}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3 text-sm">
          <p className="text-ink/85">{ar.lifecycle.confirmDescriptions.deleteAssessment}</p>
          {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : null}
        </div>
      </Dialog>
    </>
  );
}

export function DeleteAssessmentFileButton({ reportId }: { reportId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        className="text-red-700 hover:bg-red-50"
        onClick={() => setOpen(true)}
      >
        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
        {ar.lifecycle.actions.deleteFile}
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={ar.lifecycle.confirmTitles.deleteFile}
        footer={
          <>
            <Button
              variant="danger"
              loading={isPending}
              loadingText={ar.loading.saving}
              onClick={() =>
                startTransition(async () => {
                  setError(null);
                  const res = await runWithTimeout(() =>
                    deleteAssessmentFileAction({ id: reportId }),
                  );
                  if (res.ok) {
                    setOpen(false);
                    showToast(ar.lifecycle.toasts.deletedFile, "success");
                    router.refresh();
                  } else {
                    setError(res.error);
                  }
                })
              }
            >
              {ar.lifecycle.actions.deleteFile}
            </Button>
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={isPending}>
              {ar.common.cancel}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3 text-sm">
          <p className="text-ink/85">{ar.lifecycle.confirmDescriptions.deleteFile}</p>
          {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : null}
        </div>
      </Dialog>
    </>
  );
}

export function DeleteFollowupButton({ followupId }: { followupId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        className="text-red-700 hover:bg-red-50"
        aria-label={ar.lifecycle.actions.deleteFollowup}
        onClick={() => setOpen(true)}
      >
        <Trash2 className="w-4 h-4" aria-hidden="true" />
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={ar.lifecycle.confirmTitles.deleteFollowup}
        footer={
          <>
            <Button
              variant="danger"
              loading={isPending}
              loadingText={ar.loading.saving}
              onClick={() =>
                startTransition(async () => {
                  setError(null);
                  const res = await runWithTimeout(() =>
                    deleteFollowupAction({ id: followupId }),
                  );
                  if (res.ok) {
                    setOpen(false);
                    showToast(ar.lifecycle.toasts.deletedFollowup, "success");
                    router.refresh();
                  } else {
                    setError(res.error);
                  }
                })
              }
            >
              {ar.lifecycle.actions.deleteFollowup}
            </Button>
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={isPending}>
              {ar.common.cancel}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3 text-sm">
          <p className="text-ink/85">{ar.lifecycle.confirmDescriptions.deleteFollowup}</p>
          {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : null}
        </div>
      </Dialog>
    </>
  );
}
