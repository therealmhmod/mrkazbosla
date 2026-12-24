"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import { SlowWaitNotice } from "@/components/domain/slow-wait-notice";
import { showToast } from "@/components/domain/toast-provider";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { runWithTimeout } from "@/lib/action-timeout";
import { ar } from "@/lib/i18n/ar";
import { recordPayment } from "@/server/actions/billing";

type ClientOption = { id: string; fullName: string; phone: string };
type SpecialistOption = { id: string; name: string };

export function QuickPaymentDialog({
  initialClients,
  specialists,
  defaultOpen = false,
}: {
  initialClients: ClientOption[];
  specialists: SpecialistOption[];
  defaultOpen?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(defaultOpen);
  const [searchedClients, setSearchedClients] = useState<ClientOption[] | null>(null);
  const [search, setSearch] = useState("");
  const clients = search.trim() && searchedClients ? searchedClients : initialClients;
  const [clientId, setClientId] = useState(initialClients[0]?.id ?? "");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<"cash" | "vodafone_cash" | "instapay">("cash");
  const [kind, setKind] = useState<"deposit" | "session_payment" | "refund">("deposit");
  const [restrictedSpecialistId, setRestrictedSpecialistId] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const submittingRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    const q = search.trim();
    if (!q) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/clients/search?q=${encodeURIComponent(q)}`, {
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = (await res.json()) as { clients?: ClientOption[] };
        if (Array.isArray(data.clients)) {
          setSearchedClients(data.clients);
          if (data.clients.length > 0) setClientId(data.clients[0]!.id);
        }
      } catch {
        // Ignore aborted requests.
      }
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, search]);

  function onClose() {
    setOpen(false);
    setError(null);
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submittingRef.current || isPending) return;
    if (!clientId) {
      setError(ar.errors.missingClient);
      return;
    }
    submittingRef.current = true;
    startTransition(async () => {
      setError(null);
      try {
        const res = await runWithTimeout(() =>
          recordPayment({
            clientId,
            amount,
            method,
            kind,
            restrictedSpecialistId: restrictedSpecialistId || null,
            note,
          }),
        );
        if (res.ok) {
          showToast(ar.loading.savedSuccess, "success");
          setOpen(false);
          setAmount("");
          setNote("");
          router.replace("/finance");
          router.refresh();
        } else {
          setError(res.error ?? ar.actionErrors.generic);
        }
      } finally {
        submittingRef.current = false;
      }
    });
  }

  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus className="w-4 h-4" aria-hidden="true" />
        {ar.billing.recordPayment}
      </Button>

      <Dialog open={open} onClose={onClose} title={ar.billing.newPayment}>
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <Field label={ar.calendar.client} htmlFor="quick-pay-search">
            <div className="flex flex-col gap-2">
              <Input
                id="quick-pay-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={ar.clients.searchPlaceholder}
              />
              <Select
                id="quick-pay-client"
                aria-label={ar.calendar.client}
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                required
              >
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName} — {c.phone}
                  </option>
                ))}
              </Select>
            </div>
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={ar.billing.amount} htmlFor="quick-pay-amount" required>
              <Input
                id="quick-pay-amount"
                type="number"
                step="0.01"
                min="0.01"
                dir="ltr"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
              />
            </Field>
            <Field label={ar.billing.method} htmlFor="quick-pay-method" required>
              <Select
                id="quick-pay-method"
                value={method}
                onChange={(e) => setMethod(e.target.value as typeof method)}
              >
                <option value="cash">{ar.billing.methods.cash}</option>
                <option value="vodafone_cash">{ar.billing.methods.vodafone_cash}</option>
                <option value="instapay">{ar.billing.methods.instapay}</option>
              </Select>
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={ar.billing.kind} htmlFor="quick-pay-kind" required>
              <Select
                id="quick-pay-kind"
                value={kind}
                onChange={(e) => setKind(e.target.value as typeof kind)}
              >
                <option value="deposit">{ar.billing.kinds.deposit}</option>
                <option value="session_payment">{ar.billing.kinds.session_payment}</option>
                <option value="refund">{ar.billing.kinds.refund}</option>
              </Select>
            </Field>
            <Field label={ar.billing.restrictedTo} htmlFor="quick-pay-spec">
              <Select
                id="quick-pay-spec"
                value={restrictedSpecialistId}
                onChange={(e) => setRestrictedSpecialistId(e.target.value)}
              >
                <option value="">{ar.billing.anySpecialist}</option>
                {specialists.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <Field label={ar.billing.note} htmlFor="quick-pay-note">
            <Input
              id="quick-pay-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={ar.billing.notePlaceholder}
            />
          </Field>

          {error ? (
            <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </p>
          ) : null}

          <div className="flex items-center justify-end gap-2 pt-2">
            <SlowWaitNotice pending={isPending} className="me-auto" />
            <Button type="button" variant="outline" onClick={onClose} disabled={isPending}>
              {ar.common.cancel}
            </Button>
            <Button type="submit" variant="primary" loading={isPending} loadingText={ar.loading.saving}>
              {ar.billing.savePayment}
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
