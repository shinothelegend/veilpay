"use client";

import { useParams } from "next/navigation";
import { useState } from "react";
import { useOutcome } from "@/components/payroll/status";
import { Verdict } from "@/components/payroll/verdict";
import { Button, ButtonLink, ExternalLink } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Figure } from "@/components/ui/figure";
import { AddressLink, Empty, Loading, Notice, PageHeader } from "@/components/ui/parts";
import { useOperations } from "@/hooks/use-operations";
import { useAddressBook, useBatch, useBatchTransactions, type Batch, type Payment } from "@/hooks/use-payroll";
import { useVault } from "@/hooks/use-workspace";
import { vaultAbi } from "@/lib/abi";
import { txUrl } from "@/lib/config";
import { formatTime, plural, shortAddress } from "@/lib/format";

export default function PayrollDetailPage() {
  const { id: param } = useParams<{ id: string }>();
  const vault = useVault();
  const id = /^\d{1,9}$/.test(param) && Number(param) < vault.batchCount ? Number(param) : null;
  const { batch, payments, isError, refetch } = useBatch(vault.address, id);

  if (id === null) {
    return <Empty title="This payroll does not exist here" action={<ButtonLink href="/app/payroll">All payrolls</ButtonLink>}>It may belong to another of your organizations.</Empty>;
  }
  if (batch) return <Detail key={id} batch={batch} payments={payments} />;
  if (isError) return <Empty title="BNB testnet did not answer" action={<Button onClick={() => void refetch()}>Try again</Button>}>This payroll could not be loaded.</Empty>;
  return <Loading rows={6} />;
}

function Detail({ batch, payments }: { batch: Batch; payments: readonly Payment[] }) {
  const vault = useVault();
  const { run, isBusy } = useOperations();
  const { nameOf } = useAddressBook();
  const { outcome } = useOutcome(vault.address, batch);
  const [confirm, setConfirm] = useState<"pay" | "cancel" | null>(null);
  const isPending = batch.status === "pending";
  const canAct = vault.role !== "former";
  const paidOut = batch.status === "executed";
  const people = plural(batch.size, "person", "people");

  const call = (title: string, functionName: "executeBatch" | "cancelBatch" | "reevaluateBatch") => {
    setConfirm(null);
    void run(title, ({ send }) => send(title, { address: vault.address, abi: vaultAbi, functionName, args: [BigInt(batch.id)] }), { vault: vault.address, batchId: batch.id });
  };

  return (
    <>
      <PageHeader title={`Payroll ${batch.id + 1}`}>{plural(batch.size, "person", "people")}, submitted {formatTime(batch.submittedAt)}</PageHeader>
      <Verdict key={`${batch.verdict.approved}-${batch.status}`} vault={vault.address} batch={batch} />

      {isPending && canAct && (
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Button disabled={outcome !== "approved" || isBusy} onClick={() => setConfirm("pay")}>Pay {people}</Button>
          <Button variant="secondary" disabled={isBusy} onClick={() => call("Check against the budget again", "reevaluateBatch")}>Check again</Button>
          <Button variant="quiet" disabled={isBusy} onClick={() => setConfirm("cancel")}>Cancel payroll</Button>
        </div>
      )}
      {isPending && canAct && outcome === "awaiting" && <p className="mt-3 text-sm text-ash">You can pay once you have read the result.</p>}

      <div className="mt-14 grid gap-x-5 gap-y-12 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <section aria-labelledby="people-heading">
          <div className="mb-4 flex items-baseline justify-between gap-4">
            <h2 id="people-heading" className="type-title text-2xl">{paidOut ? "What was paid" : "Amounts"}</h2>
          </div>
          <ul className="rows">
            {payments.map((p) => {
              const name = nameOf(p.contributor);
              return (
                <li key={p.contributor} className="flex min-h-15 items-center justify-between gap-5 border-b border-line py-3">
                  <span className="min-w-0"><span className="block truncate font-medium">{name ?? shortAddress(p.contributor)}</span><AddressLink address={p.contributor} className="text-sm text-ash" /></span>
                  <span className="text-lg"><Figure handle={paidOut ? p.paid : p.amount} contract={vault.address} bars={14} /></span>
                </li>
              );
            })}
          </ul>
          <p className="flex items-center justify-between gap-5 px-5 py-5 text-xl sm:px-7 font-semibold"><span>{paidOut ? "Total requested" : "Total"}</span><Figure handle={batch.total} contract={vault.address} bars={14} /></p>
        </section>
        <Timeline batch={batch} />
      </div>

      <Dialog open={confirm === "pay"} onClose={() => setConfirm(null)} title={`Pay ${people}?`}>
        <p className="text-ash">This moves encrypted cUSDC from the treasury to {batch.size === 1 ? "this person" : "everyone in this payroll"}. It cannot be reversed.</p>
        <p className="mt-6 flex items-center justify-between gap-4 border-y border-line py-4 text-xl font-semibold"><span>Total</span><Figure handle={batch.total} contract={vault.address} bars={14} /></p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button onClick={() => call("Pay payroll", "executeBatch")}>Pay {people}</Button>
          <Button variant="secondary" onClick={() => setConfirm(null)}>Not yet</Button>
        </div>
      </Dialog>
      <Dialog open={confirm === "cancel"} onClose={() => setConfirm(null)} title="Cancel this payroll?">
        <p className="text-ash">It closes for good, and nobody is paid. You can submit a new one at any time.</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button variant="danger" onClick={() => call("Cancel payroll", "cancelBatch")}>Cancel payroll</Button>
          <Button variant="secondary" onClick={() => setConfirm(null)}>Keep it</Button>
        </div>
      </Dialog>
    </>
  );
}

function Timeline({ batch }: { batch: Batch }) {
  const vault = useVault();
  const { data, isPending, isError } = useBatchTransactions(vault.address, batch);
  const link = (hash: string | null | undefined) =>
    hash ? <ExternalLink href={txUrl(hash)}>View transaction</ExternalLink> : <span className="text-ash">{isPending ? "Finding the transaction" : isError ? "Transaction lookup failed" : "Transaction not found by this node"}</span>;
  return (
    <section aria-labelledby="record-heading">
      <h2 id="record-heading" className="type-title mb-4 text-2xl">Public record</h2>
      <dl className="panel grid gap-5 p-6 text-[0.9375rem]">
        <div>
          <dt className="font-semibold">Submitted</dt>
          <dd className="mt-0.5 grid gap-0.5 pointer-coarse:gap-5"><span className="text-ash">{formatTime(batch.submittedAt)} by <AddressLink address={batch.manager} /></span>{link(data?.submitted)}</dd>
        </div>
        {batch.closedBlock > 0 && (
          <div>
            <dt className="font-semibold">{batch.status === "executed" ? "Executed" : "Cancelled"}</dt>
            <dd className="mt-0.5 grid gap-0.5 pointer-coarse:gap-5"><span className="text-ash">{formatTime(batch.closedAt)} by <AddressLink address={batch.closedBy} /></span>{link(data?.closed)}</dd>
          </div>
        )}
        <div><dt className="font-semibold">Contract</dt><dd className="mt-0.5"><AddressLink address={vault.address} /></dd></div>
      </dl>
      <div className="mt-6"><Notice>Anyone can see these facts and the addresses that were paid. Nobody can see an amount without permission.</Notice></div>
    </section>
  );
}
