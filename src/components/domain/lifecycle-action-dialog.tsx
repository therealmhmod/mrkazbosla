"use client";

import { Archive, RotateCcw, Trash2, AlertTriangle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import { Money, Num } from "@/components/domain/format";
import { showToast } from "@/components/domain/toast-provider";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import type {
  ClientConsequences,
  ServiceConsequences,
  SpecialistConsequences,
} from "@/db/queries/lifecycle";
import { runWithTimeout } from "@/lib/action-timeout";
import { ar } from "@/lib/i18n/ar";
import {
  archiveClientAction,
  archiveServiceAction,
  archiveSpecialistAction,
  previewClientConsequences,
  previewServiceConsequences,
  previewSpecialistConsequences,
  purgeOrAnonymizeClientAction,
  purgeServiceAction,
  purgeSpecialistAction,
  restoreClientAction,
  restoreServiceAction,
  restoreSpecialistAction,
  trashClientAction,
  trashServiceAction,
  trashSpecialistAction,
} from "@/server/actions/lifecycle";

export type LifecycleEntityKind = "client" | "specialist" | "service";
export type LifecycleOperation = "archive" | "trash" | "restore" | "purge";

type AnyConsequences = ClientConsequences | SpecialistConsequences | ServiceConsequences;

function isClientConsequences(c: AnyConsequences, kind: LifecycleEntityKind): c is ClientConsequences {
  return kind === "client";
}

function isSpecialistConsequences(
  c: AnyConsequences,
  kind: LifecycleEntityKind,
): c is SpecialistConsequences {
  return kind === "specialist";
}

function dialogTitle(kind: LifecycleEntityKind, op: LifecycleOperation, hasHistory: boolean): string {
  if (kind === "client") {
    if (op === "archive") return ar.lifecycle.confirmTitles.archiveClient;
    if (op === "trash") return ar.lifecycle.confirmTitles.trashClient;
    if (op === "restore") return ar.lifecycle.confirmTitles.restoreClient;
    return hasHistory
      ? ar.lifecycle.confirmTitles.anonymizeClient
      : ar.lifecycle.confirmTitles.purgeClient;
  }
  if (kind === "specialist") {
    if (op === "archive") return ar.lifecycle.confirmTitles.archiveSpecialist;
    if (op === "trash") return ar.lifecycle.confirmTitles.trashSpecialist;
    if (op === "restore") return ar.lifecycle.confirmTitles.restoreSpecialist;
    return ar.lifecycle.confirmTitles.purgeSpecialist;
  }
  if (op === "archive") return ar.lifecycle.confirmTitles.archiveService;
  if (op === "trash") return ar.lifecycle.confirmTitles.trashService;
  if (op === "restore") return ar.lifecycle.confirmTitles.restoreService;
  return ar.lifecycle.confirmTitles.purgeService;
}

export function LifecycleActionDialog({
  open,
  onClose,
  entityKind,
  entityId,
  entityName,
  operation,
  redirectAfter,
}: {
  open: boolean;
  onClose: () => void;
  entityKind: LifecycleEntityKind;
  entityId: string;
  entityName: string;
  operation: LifecycleOperation;
  redirectAfter?: string;
}) {
  const router = useRouter();
  const [preview, setPreview] = useState<AnyConsequences | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(open);
  const [reason, setReason] = useState("");
  const [cancelFuture, setCancelFuture] = useState(false);
  const [typedConfirm, setTypedConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const submittingRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    const load = async () => {
      const res =
        entityKind === "client"
          ? await runWithTimeout(() => previewClientConsequences({ id: entityId }))
          : entityKind === "specialist"
            ? await runWithTimeout(() => previewSpecialistConsequences({ id: entityId }))
            : await runWithTimeout(() => previewServiceConsequences({ id: entityId }));
      if (cancelled) return;
      setLoadingPreview(false);
      if (res.ok) setPreview(res.data);
      else setError(res.error);
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [open, entityKind, entityId]);

  const hasHistory = preview?.hasHistory ?? false;
  const blockedPurge = operation === "purge" && entityKind !== "client" && hasHistory;
  const needsTypedConfirm = operation === "purge" && !blockedPurge;
  const confirmMatches =
    typedConfirm.trim() === ar.lifecycle.typedConfirmWord ||
    typedConfirm.trim() === entityName.trim();

  async function undoRestore() {
    const res =
      entityKind === "client"
        ? await runWithTimeout(() => restoreClientAction({ id: entityId }))
        : entityKind === "specialist"
          ? await runWithTimeout(() => restoreSpecialistAction({ id: entityId }))
          : await runWithTimeout(() => restoreServiceAction({ id: entityId }));
    if (res.ok) {
      showToast(ar.lifecycle.toasts.restored, "success");
      router.refresh();
    } else {
      showToast(res.error, "error");
    }
  }

  function submit() {
    if (submittingRef.current || blockedPurge) return;
    if (needsTypedConfirm && !confirmMatches) {
      setError(ar.lifecycle.errors.confirmationMismatch);
      return;
    }
    submittingRef.current = true;
    startTransition(async () => {
      setError(null);
      try {
        let ok = false;
        let errMsg: string | null = null;
        let successToast: string = ar.lifecycle.toasts.archived;
        let allowUndo = false;

        if (entityKind === "client") {
          if (operation === "archive") {
            const r = await runWithTimeout(() =>
              archiveClientAction({ id: entityId, reason, cancelFuture }),
            );
            ok = r.ok;
            errMsg = r.ok ? null : r.error;
            successToast = ar.lifecycle.toasts.archived;
            allowUndo = true;
          } else if (operation === "trash") {
            const r = await runWithTimeout(() =>
              trashClientAction({ id: entityId, reason, cancelFuture }),
            );
            ok = r.ok;
            errMsg = r.ok ? null : r.error;
            successToast = ar.lifecycle.toasts.trashed;
            allowUndo = true;
          } else if (operation === "restore") {
            const r = await runWithTimeout(() => restoreClientAction({ id: entityId }));
            ok = r.ok;
            errMsg = r.ok ? null : r.error;
            successToast = ar.lifecycle.toasts.restored;
          } else {
            const r = await runWithTimeout(() =>
              purgeOrAnonymizeClientAction({ id: entityId, confirmation: typedConfirm }),
            );
            ok = r.ok;
            errMsg = r.ok ? null : r.error;
            successToast =
              r.ok && r.data.mode === "anonymized"
                ? ar.lifecycle.toasts.anonymized
                : ar.lifecycle.toasts.purged;
          }
        } else if (entityKind === "specialist") {
          if (operation === "archive") {
            const r = await runWithTimeout(() =>
              archiveSpecialistAction({ id: entityId, reason, cancelFuture }),
            );
            ok = r.ok;
            errMsg = r.ok ? null : r.error;
            successToast = ar.lifecycle.toasts.archived;
            allowUndo = true;
          } else if (operation === "trash") {
            const r = await runWithTimeout(() =>
              trashSpecialistAction({ id: entityId, reason, cancelFuture }),
            );
            ok = r.ok;
            errMsg = r.ok ? null : r.error;
            successToast = ar.lifecycle.toasts.trashed;
            allowUndo = true;
          } else if (operation === "restore") {
            const r = await runWithTimeout(() => restoreSpecialistAction({ id: entityId }));
            ok = r.ok;
            errMsg = r.ok ? null : r.error;
            successToast = ar.lifecycle.toasts.restored;
          } else {
            const r = await runWithTimeout(() =>
              purgeSpecialistAction({ id: entityId, confirmation: typedConfirm }),
            );
            ok = r.ok;
            errMsg = r.ok ? null : r.error;
            successToast = ar.lifecycle.toasts.purged;
          }
        } else {
          if (operation === "archive") {
            const r = await runWithTimeout(() =>
              archiveServiceAction({ id: entityId, reason, cancelFuture }),
            );
            ok = r.ok;
            errMsg = r.ok ? null : r.error;
            successToast = ar.lifecycle.toasts.archived;
            allowUndo = true;
          } else if (operation === "trash") {
            const r = await runWithTimeout(() =>
              trashServiceAction({ id: entityId, reason, cancelFuture }),
            );
            ok = r.ok;
            errMsg = r.ok ? null : r.error;
            successToast = ar.lifecycle.toasts.trashed;
            allowUndo = true;
          } else if (operation === "restore") {
            const r = await runWithTimeout(() => restoreServiceAction({ id: entityId }));
            ok = r.ok;
            errMsg = r.ok ? null : r.error;
            successToast = ar.lifecycle.toasts.restored;
          } else {
            const r = await runWithTimeout(() =>
              purgeServiceAction({ id: entityId, confirmation: typedConfirm }),
            );
            ok = r.ok;
            errMsg = r.ok ? null : r.error;
            successToast = ar.lifecycle.toasts.purged;
          }
        }

        if (ok) {
          onClose();
          showToast(
            successToast,
            "success",
            allowUndo
              ? { actionLabel: ar.lifecycle.actions.undo, onAction: undoRestore }
              : undefined,
          );
          if (redirectAfter) router.push(redirectAfter);
          router.refresh();
        } else {
          setError(errMsg ?? ar.actionErrors.generic);
        }
      } finally {
        submittingRef.current = false;
      }
    });
  }

  const confirmLabel =
    operation === "archive"
      ? ar.lifecycle.actions.archive
      : operation === "trash"
        ? ar.lifecycle.actions.trash
        : operation === "restore"
          ? ar.lifecycle.actions.restore
          : entityKind === "client" && hasHistory
            ? ar.lifecycle.actions.anonymize
            : ar.lifecycle.actions.purge;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={dialogTitle(entityKind, operation, hasHistory)}
      footer={
        <>
          <Button
            variant={operation === "restore" ? "primary" : "danger"}
            loading={isPending}
            loadingText={ar.loading.saving}
            disabled={loadingPreview || blockedPurge || (needsTypedConfirm && !confirmMatches)}
            onClick={submit}
          >
            {confirmLabel}
          </Button>
          <Button variant="ghost" onClick={onClose} disabled={isPending}>
            {ar.common.cancel}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4 text-sm">
        <p className="font-semibold text-ink">{entityName}</p>
        <p className="text-ink/85 leading-relaxed">
          {operation === "archive"
            ? ar.lifecycle.confirmDescriptions.archive
            : operation === "trash"
              ? ar.lifecycle.confirmDescriptions.trash
              : operation === "restore"
                ? ar.lifecycle.confirmDescriptions.restore
                : blockedPurge
                  ? ar.lifecycle.hasHistoryBlocked
                  : entityKind === "client" && hasHistory
                    ? ar.lifecycle.hasHistoryAnonymize
                    : ar.lifecycle.noHistoryHardDelete}
        </p>

        {loadingPreview ? (
          <div className="rounded-xl border border-line bg-subtle/50 p-3 flex flex-col gap-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-4 w-56" />
          </div>
        ) : preview ? (
          <div className="rounded-xl border border-line bg-subtle/50 p-3.5 flex flex-col gap-2">
            <p className="text-xs font-semibold text-muted">{ar.lifecycle.consequencesTitle}</p>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-muted">{ar.lifecycle.futureAppointments}:</span>
                <strong className={preview.futureAppointments > 0 ? "text-amber-800" : "text-ink"}>
                  <Num value={preview.futureAppointments} />
                </strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-muted">{ar.lifecycle.pastSessions}:</span>
                <strong className="text-ink">
                  <Num value={preview.pastSessions} />
                </strong>
              </div>
              {isClientConsequences(preview, entityKind) ? (
                <>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted">{ar.lifecycle.paymentsCount}:</span>
                    <strong className="text-ink">
                      <Num value={preview.paymentsCount} />
                    </strong>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted">{ar.lifecycle.filesCount}:</span>
                    <strong className="text-ink">
                      <Num value={preview.filesCount} />
                    </strong>
                  </div>
                  <div className="flex justify-between gap-2 col-span-2 pt-1 border-t border-line">
                    <span className="text-muted">{ar.lifecycle.currentBalance}:</span>
                    <Money
                      piasters={preview.balancePiasters}
                      className={
                        preview.balancePiasters < 0
                          ? "font-semibold text-red-700"
                          : preview.balancePiasters > 0
                            ? "font-semibold text-green-700"
                            : "font-semibold text-muted"
                      }
                    />
                  </div>
                </>
              ) : null}
              {isSpecialistConsequences(preview, entityKind) ? (
                <div className="flex justify-between gap-2 col-span-2 pt-1 border-t border-line">
                  <span className="text-muted">{ar.lifecycle.unpaidSpecialistBalance}:</span>
                  <Money piasters={preview.unpaidBalancePiasters} className="font-semibold text-amber-800" />
                </div>
              ) : null}
            </div>
            {operation === "restore" &&
            isClientConsequences(preview, entityKind) &&
            preview.restorePhoneConflict ? (
              <div className="mt-2 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-700 mt-0.5" aria-hidden="true" />
                <span>
                  {ar.lifecycle.restorePhoneConflictPrefix} {preview.restorePhoneConflict.fullName}
                </span>
              </div>
            ) : null}
          </div>
        ) : null}

        {(operation === "archive" || operation === "trash") &&
        preview &&
        preview.futureAppointments > 0 ? (
          <label className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50/70 p-3 cursor-pointer">
            <input
              type="checkbox"
              checked={cancelFuture}
              onChange={(e) => setCancelFuture(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-line text-primary focus:ring-primary/40"
            />
            <span className="flex flex-col gap-0.5">
              <span className="font-medium text-ink">{ar.lifecycle.cancelFutureLabel}</span>
              <span className="text-xs text-muted">{ar.lifecycle.keepFutureHint}</span>
            </span>
          </label>
        ) : null}

        {operation === "archive" || operation === "trash" ? (
          <Field label={ar.lifecycle.reasonLabel} htmlFor="lifecycle-reason">
            <Input
              id="lifecycle-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={ar.lifecycle.reasonPlaceholder}
              maxLength={500}
            />
          </Field>
        ) : null}

        {needsTypedConfirm ? (
          <Field
            label={`${ar.lifecycle.typedConfirmLabel} "${ar.lifecycle.typedConfirmWord}"`}
            htmlFor="lifecycle-typed-confirm"
          >
            <Input
              id="lifecycle-typed-confirm"
              data-testid="lifecycle-typed-confirm"
              value={typedConfirm}
              onChange={(e) => setTypedConfirm(e.target.value)}
              placeholder={ar.lifecycle.typedConfirmPlaceholder}
              autoComplete="off"
            />
          </Field>
        ) : null}

        {error ? (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        ) : null}
      </div>
    </Dialog>
  );
}

/** Compact row or header action buttons for archive / restore / trash / purge. */
export function LifecycleRowActions({
  entityKind,
  entityId,
  entityName,
  state,
  redirectOnChange,
}: {
  entityKind: LifecycleEntityKind;
  entityId: string;
  entityName: string;
  state: "active" | "archived" | "trash";
  redirectOnChange?: string;
}) {
  const [op, setOp] = useState<LifecycleOperation | null>(null);

  return (
    <>
      <div className="inline-flex items-center gap-1">
        {state === "active" ? (
          <>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              aria-label={`${ar.lifecycle.actions.archive}: ${entityName}`}
              onClick={() => setOp("archive")}
            >
              <Archive className="w-4 h-4" aria-hidden="true" />
              <span className="hidden xl:inline">{ar.lifecycle.actions.archive}</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="text-red-700 hover:bg-red-50"
              aria-label={`${ar.lifecycle.actions.trash}: ${entityName}`}
              onClick={() => setOp("trash")}
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              <span className="hidden xl:inline">{ar.lifecycle.actions.trash}</span>
            </Button>
          </>
        ) : state === "archived" ? (
          <>
            <Button
              type="button"
              size="sm"
              variant="outline"
              aria-label={`${ar.lifecycle.actions.restore}: ${entityName}`}
              onClick={() => setOp("restore")}
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              {ar.lifecycle.actions.restore}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="text-red-700 hover:bg-red-50"
              aria-label={`${ar.lifecycle.actions.trash}: ${entityName}`}
              onClick={() => setOp("trash")}
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
            </Button>
          </>
        ) : (
          <>
            <Button
              type="button"
              size="sm"
              variant="outline"
              aria-label={`${ar.lifecycle.actions.restore}: ${entityName}`}
              onClick={() => setOp("restore")}
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              {ar.lifecycle.actions.restore}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="danger"
              aria-label={`${ar.lifecycle.actions.purge}: ${entityName}`}
              onClick={() => setOp("purge")}
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              {ar.lifecycle.actions.purge}
            </Button>
          </>
        )}
      </div>

      {op ? (
        <LifecycleActionDialog
          open={true}
          onClose={() => setOp(null)}
          entityKind={entityKind}
          entityId={entityId}
          entityName={entityName}
          operation={op}
          redirectAfter={redirectOnChange}
        />
      ) : null}
    </>
  );
}
