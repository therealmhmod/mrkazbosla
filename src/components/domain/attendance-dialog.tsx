"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";

import { SlowWaitNotice } from "@/components/domain/slow-wait-notice";
import { showToast } from "@/components/domain/toast-provider";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, InputGroup, Select, Textarea } from "@/components/ui/input";
import { runWithTimeout } from "@/lib/action-timeout";
import { normalizeDigits } from "@/lib/digits";

import { uploadFile } from "./assessment-form";
import { ar } from "@/lib/i18n/ar";
import { formatMoney, parseToPiasters, piastersToDecimalString } from "@/lib/money";
import { cn } from "@/lib/utils";
import { markAttended } from "@/server/actions/billing";

type PayMode = "balance" | "now" | "debt";

export function AttendanceDialog({
  appointmentId,
  priceDecimal,
  defaultDiscountDecimal,
  specialistShareDecimal,
  balancePiasters,
  isAssessmentService = false,
  serviceName = "",
  onClose,
}: {
  appointmentId: string;
  priceDecimal: string;
  defaultDiscountDecimal: string;
  specialistShareDecimal: string;
  balancePiasters: number;
  isAssessmentService?: boolean;
  serviceName?: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const [discount, setDiscount] = useState(() =>
    piastersToDecimalString(parseToPiasters(defaultDiscountDecimal)),
  );
  const [mode, setMode] = useState<PayMode>("balance");
  const [payNowAmount, setPayNowAmount] = useState("");
  const [payMethod, setPayMethod] = useState<"cash" | "vodafone_cash" | "instapay">("cash");
  const [testName, setTestName] = useState(serviceName);
  const [resultSummary, setResultSummary] = useState("");
  const [reportText, setReportText] = useState("");
  const [assessFile, setAssessFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const submittingRef = useRef(false);

  const price = parseToPiasters(priceDecimal);
  const discountPiasters = (() => {
    try {
      return parseToPiasters(discount || "0");
    } catch {
      return 0;
    }
  })();
  const finalPrice = price - discountPiasters;
  const share = parseToPiasters(specialistShareDecimal);
  const center = finalPrice - share;

  function submit() {
    if (submittingRef.current || isPending) return;
    submittingRef.current = true;
    startTransition(async () => {
      setError(null);
      try {
        const uploaded = isAssessmentService && assessFile ? await uploadFile(assessFile) : null;
        const effectivePayNow =
          mode === "now" ? (payNowAmount || piastersToDecimalString(finalPrice)) : "0";
        const result = await runWithTimeout(() =>
          markAttended({
            appointmentId,
            discountOverride: discount || "0",
            payNowAmount: effectivePayNow,
            payMethod: mode === "now" ? payMethod : null,
            assessment: isAssessmentService
              ? { testName: testName.trim() || serviceName, resultSummary, reportText, file: uploaded }
              : null,
          }),
        );
        if (result.ok) {
          showToast(ar.loading.actionDone, "success");
          onClose();
          router.refresh();
        } else {
          setError(result.error ?? ar.actionErrors.generic);
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : ar.assessments.uploadFailed);
      } finally {
        submittingRef.current = false;
      }
    });
  }

  const option = (id: PayMode, title: string, subtitle: string) => (
    <label
      className={cn(
        "flex items-start gap-3 rounded-xl border p-4 cursor-pointer",
        mode === id ? "border-primary bg-primary-50/50 ring-1 ring-primary" : "border-line hover:bg-subtle",
      )}
    >
      <input
        type="radio"
        name="pay-mode"
        checked={mode === id}
        onChange={() => setMode(id)}
        className="mt-1 accent-[#9A7208]"
        aria-label={title}
      />
      <span className="flex-1">
        <span className="block text-sm font-semibold text-ink">{title}</span>
        <span className="block text-xs text-muted mt-0.5">{subtitle}</span>
      </span>
    </label>
  );

  return (
    <Dialog
      open
      onClose={onClose}
      title={ar.billing.attendTitle}
      wide
      footer={
        <>
          <Button
            variant="primary"
            onClick={submit}
            loading={isPending}
            loadingText={ar.loading.saving}
          >
            {ar.billing.confirmAttendance}
          </Button>
          <Button variant="ghost" onClick={onClose} disabled={isPending}>
            {ar.common.cancel}
          </Button>
          <SlowWaitNotice pending={isPending} className="ms-auto" />
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="grid grid-cols-3 gap-3">
          <Field label={ar.calendar.price}>
            <div className="h-11 flex items-center rounded-lg border border-line bg-subtle px-3 text-sm">
              {formatMoney(price)}
            </div>
          </Field>
          <Field label={ar.billing.discount} hint={ar.billing.discountHint}>
            <InputGroup
              dir="ltr"
              inputMode="decimal"
              value={discount}
              onChange={(e) => setDiscount(normalizeDigits(e.target.value))}
              aria-label={ar.billing.discount}
              endAddon={ar.services.amountUnit}
            />
          </Field>
          <Field label={ar.billing.finalPrice}>
            <div className="h-11 flex items-center rounded-lg border border-primary px-3 text-sm font-bold">
              {formatMoney(finalPrice)}
            </div>
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3 rounded-xl bg-subtle border border-line p-4 text-sm">
          <div>
            <p className="text-muted">{ar.billing.specialistShare}</p>
            <p className="font-semibold text-ink mt-1">{formatMoney(share)}</p>
          </div>
          <div>
            <p className="text-muted">{ar.billing.centerShare}</p>
            <p className="font-semibold text-ink mt-1">{formatMoney(center)}</p>
          </div>
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-medium text-ink mb-2">{ar.billing.paymentMode}</legend>
          {option(
            "balance",
            ar.billing.payFromBalance,
            `${ar.billing.currentBalance} ${formatMoney(balancePiasters)} ← ${ar.billing.balanceAfterSession} ${formatMoney(balancePiasters - finalPrice)}`,
          )}
          {option("now", ar.billing.payNow, ar.billing.payNow)}
          {mode === "now" ? (
            <div className="flex flex-wrap items-end gap-3 ps-8">
              <Field label={ar.billing.amount} htmlFor="pay-now-amount">
                <Input
                  id="pay-now-amount"
                  dir="ltr"
                  inputMode="decimal"
                  placeholder={piastersToDecimalString(finalPrice)}
                  value={payNowAmount}
                  onChange={(e) => setPayNowAmount(e.target.value)}
                  className="text-start w-40"
                />
              </Field>
              <Field label={ar.billing.method} htmlFor="pay-now-method">
                <Select
                  id="pay-now-method"
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as typeof payMethod)}
                >
                  {(Object.keys(ar.billing.methods) as Array<keyof typeof ar.billing.methods>).map((m) => (
                    <option key={m} value={m}>
                      {ar.billing.methods[m]}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          ) : null}
          {option(
            "debt",
            ar.billing.addToDebt,
            `${ar.billing.currentBalance} ${formatMoney(balancePiasters - finalPrice)}`,
          )}
        </fieldset>

        {isAssessmentService ? (
          <div className="rounded-xl border border-accent/40 bg-accent-50/60 p-4 flex flex-col gap-3">
            <p className="text-sm font-semibold text-accent-700">{ar.assessments.isAssessmentService}</p>
            <Field label={ar.assessments.testName} htmlFor="att-assess-name" required>
              <Input id="att-assess-name" value={testName} onChange={(e) => setTestName(e.target.value)} />
            </Field>
            <Field label={ar.assessments.resultSummary} htmlFor="att-assess-summary">
              <Textarea id="att-assess-summary" rows={3} value={resultSummary} onChange={(e) => setResultSummary(e.target.value)} />
            </Field>
            <Field label={ar.assessments.reportText} htmlFor="att-assess-report">
              <Textarea id="att-assess-report" rows={3} value={reportText} onChange={(e) => setReportText(e.target.value)} />
            </Field>
            <Field label={ar.assessments.attachFile} htmlFor="att-assess-file" hint={ar.assessments.fileHint}>
              <Input
                id="att-assess-file"
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                onChange={(e) => setAssessFile(e.target.files?.[0] ?? null)}
              />
            </Field>
          </div>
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
