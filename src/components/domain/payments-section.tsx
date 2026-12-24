import { desc, eq } from "drizzle-orm";

import { Money } from "@/components/domain/format";
import { AddPaymentDialog } from "@/components/domain/add-payment-dialog";
import { VoidPaymentButton } from "@/components/domain/void-and-delete-buttons";
import { Card, CardHead } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { getDb, payments } from "@/db";
import { getClientBalanceInfo, getLastFinalPrice, listLedgerWithRunningBalance } from "@/db/queries/billing";
import { listSpecialists } from "@/db/queries/catalog";
import { formatDateCairo } from "@/lib/dates";
import { ar } from "@/lib/i18n/ar";
import { parseToPiasters } from "@/lib/money";
import { cn } from "@/lib/utils";

export async function PaymentsSection({
  clientId,
  canAddPayment = true,
}: {
  clientId: string;
  canAddPayment?: boolean;
}) {
  const db = getDb();
  const [info, ledger, allSpecialists, lastFinal] = await Promise.all([
    getClientBalanceInfo(db, clientId),
    listLedgerWithRunningBalance(db, clientId, 100),
    listSpecialists(db, "all"),
    getLastFinalPrice(db, clientId),
  ]);
  const specialistById = new Map(allSpecialists.map((s) => [s.id, s]));

  // Payment details (kind/method/restriction) for ledger rows that reference one.
  const paymentRows = await db
    .select()
    .from(payments)
    .where(eq(payments.clientId, clientId))
    .orderBy(desc(payments.paidAt));
  const paymentById = new Map(paymentRows.map((p) => [p.id, p]));

  const totalPaid = paymentRows
    .filter((p) => p.kind !== "refund" && p.voidedAt === null)
    .reduce((sum, p) => sum + parseToPiasters(p.amount), 0);
  const totalRefunded = paymentRows
    .filter((p) => p.kind === "refund" && p.voidedAt === null)
    .reduce((sum, p) => sum + parseToPiasters(p.amount), 0);
  const totalSessions = ledger
    .filter((l) => l.entry.entryType === "session_charge")
    .reduce((sum, l) => sum + Math.abs(parseToPiasters(l.entry.amount)), 0);

  const approxSessions =
    info.balance > 0 && lastFinal && lastFinal > 0 ? Math.floor(info.balance / lastFinal) : null;

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <div className="grid gap-4 sm:grid-cols-3">
          {[
            [ar.billing.totalPaid, totalPaid],
            [ar.billing.totalSessions, totalSessions],
            [ar.billing.totalRefunded, totalRefunded],
          ].map(([label, value]) => (
            <Card key={label as string}>
              <div className="p-4">
                <p className="text-sm text-muted">{label}</p>
                <p className="text-xl font-bold text-ink mt-1">
                  <Money piasters={value as number} />
                </p>
              </div>
            </Card>
          ))}
        </div>

        <Card>
          <div className="p-5 flex flex-col gap-2 h-full justify-between bg-primary-50/50 rounded-xl">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-muted">{ar.billing.currentBalance}</p>
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-xs font-medium",
                  info.balance >= 0 ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800",
                )}
              >
                {info.balance >= 0 ? ar.billing.creditBalance : ar.billing.debitBalance}
              </span>
            </div>
            <p className={cn("text-4xl font-bold", info.balance >= 0 ? "text-green-700" : "text-red-700")}>
              <Money piasters={info.balance} />
            </p>
            {approxSessions !== null ? (
              <p className="text-sm text-ink">
                {ar.billing.sessionsRemainingApprox} <strong dir="ltr">{approxSessions}</strong>
                {lastFinal ? (
                  <>
                    {" "}
                    <span className="text-muted">
                      ({ar.billing.basedOn} <Money piasters={lastFinal} />)
                    </span>
                  </>
                ) : null}
              </p>
            ) : null}
            <div className="text-xs text-muted border-t border-line pt-2 mt-1 flex flex-col gap-1">
              <span>
                {ar.billing.generalPool}: <Money piasters={info.generalPool} />
              </span>
              {info.restrictedPools.map((pool) => (
                <span key={pool.specialistId}>
                  {ar.billing.restrictedPoolFor} {specialistById.get(pool.specialistId)?.name ?? pool.specialistId}:{" "}
                  <Money piasters={pool.amount} />
                </span>
              ))}
            </div>
          </div>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <CardHead
          title={ar.billing.ledgerTitle}
          actions={
            canAddPayment ? (
              <AddPaymentDialog
                clientId={clientId}
                specialists={allSpecialists
                  .filter((s) => s.active && !s.archivedAt && !s.deletedAt)
                  .map((s) => ({ id: s.id, name: s.name }))}
                currentBalancePiasters={info.balance}
              />
            ) : null
          }
        />
        {ledger.length === 0 ? (
          <EmptyState title={ar.billing.ledgerTitle} text={ar.billing.ledgerEmpty} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-start text-xs font-medium text-muted border-b border-line bg-subtle/60">
                  <th scope="col" className="px-4 py-3 font-medium text-start">{ar.billing.colDate}</th>
                  <th scope="col" className="px-4 py-3 font-medium text-start">{ar.billing.colType}</th>
                  <th scope="col" className="px-4 py-3 font-medium text-start">{ar.billing.colAmount}</th>
                  <th scope="col" className="px-4 py-3 font-medium text-start">{ar.billing.colMethod}</th>
                  <th scope="col" className="px-4 py-3 font-medium text-start">{ar.billing.colRestricted}</th>
                  <th scope="col" className="px-4 py-3 font-medium text-start">{ar.billing.colBalanceAfter}</th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    <span className="sr-only">{ar.common.actions}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {ledger.map(({ entry, runningBalance }) => {
                  const payment = entry.refPaymentId ? paymentById.get(entry.refPaymentId) : undefined;
                  const canVoidPayment =
                    payment &&
                    payment.voidedAt === null &&
                    (entry.entryType === "payment" || entry.entryType === "refund");
                  const typeLabel =
                    entry.entryType === "payment"
                      ? payment?.kind === "session_payment"
                        ? ar.billing.entrySessionPayment
                        : ar.billing.entryDeposit
                      : ar.billing.entryTypes[entry.entryType as keyof typeof ar.billing.entryTypes] ??
                        entry.entryType;
                  const amount = parseToPiasters(entry.amount);
                  const restrictedName = entry.fundSpecialistId
                    ? (specialistById.get(entry.fundSpecialistId)?.name ?? entry.fundSpecialistId)
                    : ar.billing.anySpecialistShort;
                  return (
                    <tr key={entry.id} className="border-b border-line last:border-0 hover:bg-subtle/60">
                      <td className="px-4 py-3 align-middle">
                        <span dir="ltr">{formatDateCairo(entry.createdAt)}</span>
                      </td>
                      <td className="px-4 py-3 align-middle">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="rounded-md bg-subtle border border-line px-2 py-1 text-xs font-medium whitespace-nowrap">
                            {typeLabel}
                          </span>
                          {payment?.voidedAt &&
                          (entry.entryType === "payment" || entry.entryType === "refund") ? (
                            <span className="rounded-md bg-red-100 px-1.5 py-0.5 text-xs font-medium text-red-700">
                              {ar.lifecycle.badges.voided}
                            </span>
                          ) : null}
                        </span>
                      </td>
                      <td className={cn("px-4 py-3 align-middle font-semibold", amount < 0 ? "text-red-700" : "text-green-700")}>
                        <Money piasters={amount} />
                      </td>
                      <td className="px-4 py-3 align-middle text-muted whitespace-nowrap">
                        {payment ? ar.billing.methods[payment.method as keyof typeof ar.billing.methods] : "—"}
                      </td>
                      <td className="px-4 py-3 align-middle text-muted whitespace-nowrap">{restrictedName}</td>
                      <td className="px-4 py-3 align-middle font-semibold">
                        <Money piasters={runningBalance} />
                      </td>
                      <td className="px-4 py-3 align-middle text-end">
                        {canVoidPayment ? <VoidPaymentButton paymentId={payment.id} /> : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
