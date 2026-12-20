"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Money } from "@/components/domain/format";
import { Button } from "@/components/ui/button";
import { CardHead } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { ar } from "@/lib/i18n/ar";
import { formatMoney, parseToPiasters, piastersToDecimalString } from "@/lib/money";
import { saveSpecialistServices } from "@/server/actions/specialists";

export type MatrixInitialRow = {
  serviceId: string;
  serviceName: string;
  price: string;
  specialistShare: string | null;
  available: boolean;
};

function safeParse(value: string): number | null {
  try {
    return parseToPiasters(value);
  } catch {
    return null;
  }
}

export function SpecialistServicesMatrix({
  specialistId,
  rows: initialRows,
}: {
  specialistId: string;
  rows: MatrixInitialRow[];
}) {
  const router = useRouter();
  const [rows, setRows] = useState(initialRows);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [isPending, startTransition] = useTransition();

  function update(serviceId: string, patch: Partial<MatrixInitialRow>) {
    setRows((prev) => prev.map((r) => (r.serviceId === serviceId ? { ...r, ...patch } : r)));
  }

  function onSave() {
    startTransition(async () => {
      setError(null);
      setSuccess(false);
      const result = await saveSpecialistServices({
        specialistId,
        rows: rows.map((r) => ({
          serviceId: r.serviceId,
          specialistShare: r.specialistShare ?? "0",
          available: r.available,
        })),
      });
      if (result.ok) {
        setSuccess(true);
        router.refresh();
      } else {
        setError(result.fieldErrors ? ar.actionErrors.invalidInput : result.error);
      }
    });
  }

  return (
    <>
      <CardHead
        title={ar.specialists.matrixTitle}
        subtitle={ar.specialists.matrixSubtitle}
        actions={
          <Button variant="primary" onClick={onSave} disabled={isPending}>
            {ar.specialists.saveChanges}
          </Button>
        }
      />
      {error ? (
        <p role="alert" className="px-5 pb-3 text-sm text-red-700">
          {error}
        </p>
      ) : null}
      {success ? (
        <p role="status" className="px-5 pb-3 text-sm text-green-700">
          {ar.specialists.saveSuccess}
        </p>
      ) : null}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-start text-xs font-medium text-muted border-b border-line bg-subtle/60">
              <th scope="col" className="px-4 py-3 font-medium text-start">{ar.specialists.serviceColumn}</th>
              <th scope="col" className="px-4 py-3 font-medium text-start">{ar.specialists.priceColumn}</th>
              <th scope="col" className="px-4 py-3 font-medium text-start">{ar.specialists.specialistShareColumn}</th>
              <th scope="col" className="px-4 py-3 font-medium text-start">{ar.specialists.centerShareColumn}</th>
              <th scope="col" className="px-4 py-3 font-medium text-start">{ar.specialists.availableColumn}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const price = safeParse(row.price);
              const share = row.specialistShare ? safeParse(row.specialistShare) : null;
              const center = price !== null && share !== null ? price - share : null;
              return (
                <tr key={row.serviceId} className="border-b border-line last:border-0">
                  <td className="px-4 py-3 align-middle font-medium text-ink">{row.serviceName}</td>
                  <td className="px-4 py-3 align-middle">
                    {price !== null ? <Money piasters={price} /> : row.price}
                  </td>
                  <td className="px-4 py-3 align-middle">
                    <div className="relative w-36">
                      <Input
                        dir="ltr"
                        inputMode="decimal"
                        disabled={!row.available}
                        aria-label={`${ar.specialists.specialistShareColumn}: ${row.serviceName}`}
                        value={row.specialistShare ? piastersToDecimalString(parseToPiasters(row.specialistShare)) : ""}
                        onChange={(e) =>
                          update(row.serviceId, {
                            specialistShare: e.target.value === "" ? null : piastersToDecimalString(safeParse(e.target.value) ?? 0),
                          })
                        }
                        className="h-10 text-start pe-12"
                      />
                      <span className="absolute end-3 top-1/2 -translate-y-1/2 text-xs text-muted">
                        {ar.services.amountUnit}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3 align-middle font-semibold">
                    {center !== null ? <span>{formatMoney(center)}</span> : "—"}
                  </td>
                  <td className="px-4 py-3 align-middle">
                    <Switch
                      checked={row.available}
                      onCheckedChange={(v) =>
                        update(row.serviceId, {
                          available: v,
                          specialistShare: v ? (row.specialistShare ?? row.price) : row.specialistShare,
                        })
                      }
                      label={`${ar.specialists.availableColumn}: ${row.serviceName}`}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
