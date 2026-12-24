"use client";

import { Download, HandCoins, Printer } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";

import { SlowWaitNotice } from "@/components/domain/slow-wait-notice";
import { showToast } from "@/components/domain/toast-provider";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, InputGroup, Select } from "@/components/ui/input";
import { runWithTimeout } from "@/lib/action-timeout";
import { normalizeDigits } from "@/lib/digits";
import { ar } from "@/lib/i18n/ar";
import { formatMoney } from "@/lib/money";
import { toCsv } from "@/lib/csv";
import { cn } from "@/lib/utils";
import { recordPayout } from "@/server/actions/payouts";

export type StatementCsvRow = {
  dateLabel: string;
  clientName: string;
  serviceName: string;
  finalPrice: number;
  share: number;
};

export function PrintButton() {
  return (
    <Button variant="outline" onClick={() => window.print()}>
      <Printer className="w-4 h-4" aria-hidden="true" />
      {ar.statement.print}
    </Button>
  );
}

export function CsvExportButton({
  specialistName,
  rows,
}: {
  specialistName: string;
  rows: StatementCsvRow[];
}) {
  function onClick() {
    const header = [
      ar.statement.colDate,
      ar.statement.colClient,
      ar.statement.colService,
      ar.statement.colFinalPrice,
      ar.statement.colShare,
    ];
    const body = rows.map((r) => [
      r.dateLabel,
      r.clientName,
      r.serviceName,
      String(r.finalPrice / 100),
      String(r.share / 100),
    ]);
    const csv = `﻿${toCsv([header, ...body])}`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `كشف-حساب-${specialistName}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }
  return (
    <Button variant="outline" onClick={onClick}>
      <Download className="w-4 h-4" aria-hidden="true" />
      {ar.statement.exportCsv}
    </Button>
  );
}

export function RecordPayoutButton({
  specialistId,
  remainingPiasters,
}: {
  specialistId: string;
  remainingPiasters: number;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<"cash" | "vodafone_cash" | "instapay">("cash");
  const [date, setDate] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const submittingRef = useRef(false);

  function submit() {
    if (submittingRef.current || isPending) return;
    submittingRef.current = true;
    startTransition(async () => {
      setError(null);
      try {
        const result = await runWithTimeout(() =>
          recordPayout({
            specialistId,
            amount,
            method,
            paidAt: date || null,
            note,
          }),
        );
        if (result.ok) {
          showToast(ar.statement.payoutSaved, "success");
          setOpen(false);
          setAmount("");
          setNote("");
          router.refresh();
        } else {
          setError(result.error ?? ar.actionErrors.generic);
        }
      } finally {
        submittingRef.current = false;
      }
    });
  }

  return (
    <>
      <Button variant="primary" onClick={() => setOpen(true)}>
        <HandCoins className="w-4 h-4" aria-hidden="true" />
        {ar.statement.recordPayout}
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={ar.statement.recordPayout}
        footer={
          <>
            <Button
              variant="primary"
              onClick={submit}
              loading={isPending}
              loadingText={ar.loading.saving}
            >
              {ar.billing.savePayment}
            </Button>
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={isPending}>
              {ar.common.cancel}
            </Button>
            <SlowWaitNotice pending={isPending} className="ms-auto" />
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="rounded-xl bg-accent-50 border border-accent/30 p-3 text-sm text-ink">
            {ar.statement.remainingForSpecialist}:{" "}
            <span className="font-bold">{formatMoney(remainingPiasters)}</span>
          </div>
          <Field label={ar.statement.amount} htmlFor="payout-amount" required>
            <InputGroup
              id="payout-amount"
              dir="ltr"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(normalizeDigits(e.target.value))}
              containerClassName="h-12"
              className="text-lg"
              endAddon={ar.services.amountUnit}
            />
          </Field>
          <Field label={ar.billing.method} htmlFor="payout-method">
            <Select
              id="payout-method"
              value={method}
              onChange={(e) => setMethod(e.target.value as typeof method)}
            >
              {(Object.keys(ar.billing.methods) as Array<keyof typeof ar.billing.methods>).map((m) => (
                <option key={m} value={m}>
                  {ar.billing.methods[m]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={ar.statement.date} htmlFor="payout-date">
            <Input id="payout-date" type="date" dir="ltr" value={date} onChange={(e) => setDate(e.target.value)} className="text-start" />
          </Field>
          <Field label={ar.statement.note} htmlFor="payout-note">
            <Input id="payout-note" value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          {error ? (
            <p role="alert" className={cn("text-sm text-red-700")}>
              {error}
            </p>
          ) : null}
        </div>
      </Dialog>
    </>
  );
}
