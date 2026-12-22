"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { ar } from "@/lib/i18n/ar";
import { formatMoney, parseToPiasters } from "@/lib/money";
import { recordPayment } from "@/server/actions/billing";

type Method = "cash" | "vodafone_cash" | "instapay";
type Kind = "deposit" | "session_payment" | "refund";

export function AddPaymentDialog({
  clientId,
  specialists,
  currentBalancePiasters,
}: {
  clientId: string;
  specialists: Array<{ id: string; name: string }>;
  currentBalancePiasters: number;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<Method>("cash");
  const [kind, setKind] = useState<Kind>("deposit");
  const [restrictedId, setRestrictedId] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const parsed = (() => {
    try {
      return parseToPiasters(amount || "0");
    } catch {
      return 0;
    }
  })();
  const balanceAfter = kind === "refund" ? currentBalancePiasters - parsed : currentBalancePiasters + parsed;

  function submit() {
    startTransition(async () => {
      setError(null);
      const result = await recordPayment({
        clientId,
        amount,
        method,
        kind,
        restrictedSpecialistId: restrictedId || null,
        note,
      });
      if (result.ok) {
        setOpen(false);
        setAmount("");
        setNote("");
        router.refresh();
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <>
      <Button variant="primary" onClick={() => setOpen(true)}>
        <Plus className="w-4 h-4" aria-hidden="true" />
        {ar.billing.newPayment}
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={ar.billing.recordPayment}
        footer={
          <>
            <Button variant="primary" onClick={submit} disabled={isPending}>
              {ar.billing.savePayment}
            </Button>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {ar.common.cancel}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Field label={ar.billing.amount} htmlFor="pay-amount" required>
            <div className="relative">
              <Input
                id="pay-amount"
                dir="ltr"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="h-12 text-start pe-12 text-lg"
              />
              <span className="absolute end-3 top-1/2 -translate-y-1/2 text-muted">
                {ar.services.amountUnit}
              </span>
            </div>
          </Field>
          <Field label={ar.billing.method} htmlFor="pay-method">
            <Select id="pay-method" value={method} onChange={(e) => setMethod(e.target.value as Method)}>
              {(Object.keys(ar.billing.methods) as Method[]).map((m) => (
                <option key={m} value={m}>
                  {ar.billing.methods[m]}
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label={ar.billing.kind} htmlFor="pay-kind">
              <Select id="pay-kind" value={kind} onChange={(e) => setKind(e.target.value as Kind)}>
                {(Object.keys(ar.billing.kinds) as Kind[]).map((k) => (
                  <option key={k} value={k}>
                    {ar.billing.kinds[k]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={ar.billing.restrictedTo} htmlFor="pay-restricted">
              <Select id="pay-restricted" value={restrictedId} onChange={(e) => setRestrictedId(e.target.value)}>
                <option value="">{ar.billing.anySpecialist}</option>
                {specialists.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label={ar.billing.note} htmlFor="pay-note">
            <Input id="pay-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder={ar.billing.notePlaceholder} />
          </Field>
          <p className="text-sm text-muted">
            {ar.billing.balanceAfter}: <span className="font-semibold text-ink">{formatMoney(balanceAfter)}</span>
          </p>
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
