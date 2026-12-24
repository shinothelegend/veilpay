"use client";

import Link from "next/link";
import { ExternalLink } from "@/components/ui/button";
import { AddressLink, Empty, Loading, Notice, PageHeader } from "@/components/ui/parts";
import { logKey, type LoggedTransaction } from "@/hooks/use-operations";
import { useBatches, useBatchTransactions, type Batch } from "@/hooks/use-payroll";
import { useVault, useWorkspace } from "@/hooks/use-workspace";
import { txUrl } from "@/lib/config";
import { formatTime, plural, shortAddress } from "@/lib/format";
import { useStored } from "@/lib/storage";

const NONE: LoggedTransaction[] = [];

export default function ActivityPage() {
  const vault = useVault();
  const { account } = useWorkspace();
  const { batches, isPending, isError } = useBatches(vault.address, vault.batchCount, 20);
  const [log] = useStored<LoggedTransaction[]>(logKey(account), NONE);
  const mine = log.filter((tx) => !tx.vault || tx.vault === vault.address);

  return (
    <>
      <PageHeader title="Activity">What the public record shows about this organization. None of it includes an amount.</PageHeader>

      <section aria-labelledby="payroll-history">
        <h2 id="payroll-history" className="type-title mb-4 text-2xl">Payroll history</h2>
        {vault.batchCount === 0 ? <Empty title="Nothing yet">Every payroll you submit, pay or cancel is listed here, read from BNB testnet.</Empty>
          : isError && batches.length === 0 ? <Notice tone="flame">BNB testnet did not answer. The list reloads by itself in a few seconds.</Notice>
          : isPending ? <Loading /> : <ul className="rows">{batches.map((b) => <PayrollRow key={b.id} batch={b} />)}</ul>}
        {vault.batchCount > 20 && <p className="mt-4 text-sm text-ash">Showing the last 20 of {vault.batchCount}.</p>}
        <p className="mt-4 text-sm text-ash">Contract: <AddressLink address={vault.address} /></p>
      </section>

      <section aria-labelledby="my-transactions" className="mt-16">
        <h2 id="my-transactions" className="type-title mb-1 text-2xl">Sent from this browser</h2>
        <p className="mb-4 text-ash">Every transaction this wallet signed in VEILPAY on this device.</p>
        {mine.length === 0 ? <Empty title="Nothing sent yet">Transactions you sign from this browser show up here with their hash.</Empty> : (
          <ul className="rows">
            {mine.slice(0, 60).map((tx) => (
              <li key={tx.hash} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-1 border-b border-line py-3.5 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_auto]">
                <span className="font-medium">{tx.label}{tx.batchId !== null && <span className="text-ash">, payroll {tx.batchId + 1}</span>}</span>
                <span className="text-sm text-ash max-sm:order-3 max-sm:col-span-2">{formatTime(tx.time)}</span>
                <span className="flex items-center justify-end gap-4 text-[0.9375rem]">
                  <span className={tx.status === "reverted" ? "text-flame" : tx.status === "pending" ? "text-ice" : "text-ash max-sm:sr-only"}>{{ confirmed: "Confirmed", reverted: "Reverted", pending: "Not confirmed yet" }[tx.status]}</span>
                  <ExternalLink href={txUrl(tx.hash)} className="type-narrow">{shortAddress(tx.hash)}</ExternalLink>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function PayrollRow({ batch }: { batch: Batch }) {
  const vault = useVault();
  const { data, isPending } = useBatchTransactions(vault.address, batch);
  const events = [
    ...(batch.closedBlock ? [{ label: batch.status === "executed" ? "Executed" : "Cancelled", at: batch.closedAt, hash: data?.closed }] : []),
    { label: "Submitted", at: batch.submittedAt, hash: data?.submitted },
  ];
  return (
    <li className="grid gap-x-8 gap-y-3 border-b border-line py-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
      <div>
        <Link href={`/app/payroll/${batch.id}`} className="inline-flex min-h-8 items-center pointer-coarse:min-h-11 font-semibold underline decoration-edge underline-offset-4 hover:decoration-spark">Payroll {batch.id + 1}</Link>
        <p className="text-sm text-ash">{plural(batch.size, "recipient")}</p>
      </div>
      <ul className="grid gap-2.5 pointer-coarse:gap-5">
        {events.map((e) => (
          <li key={e.label} className="grid grid-cols-[5rem_minmax(0,1fr)_auto] items-baseline gap-2 text-sm sm:grid-cols-[6rem_minmax(0,1fr)_auto] sm:gap-4 sm:text-[0.9375rem]">
            <span className="font-medium">{e.label}</span>
            <span className="text-ash">{formatTime(e.at)}</span>
            {e.hash ? <ExternalLink href={txUrl(e.hash)} className="type-narrow">{shortAddress(e.hash)}</ExternalLink> : <span className="text-ash">{isPending ? "Finding" : "Not found"}</span>}
          </li>
        ))}
      </ul>
    </li>
  );
}
