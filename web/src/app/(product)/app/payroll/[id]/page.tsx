"use client";

import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useOutcome } from "@/components/payroll/status";
import { Verdict, VERDICT_HEIGHT } from "@/components/payroll/verdict";
import { Button, ButtonLink, ExternalLink } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Figure } from "@/components/ui/figure";
import { AddressLink, Empty, Loading, Notice, PageHeader } from "@/components/ui/parts";
import { AddressMark } from "@/components/ui/mark";
import { useFigures, useReadAmounts } from "@/hooks/use-figures";
import { useOperations } from "@/hooks/use-operations";
import { useAddressBook, useBatch, useBatchTransactions, useListedBatch, type Batch, type Payment } from "@/hooks/use-payroll";
import { useVault, useWorkspace } from "@/hooks/use-workspace";
import { vaultAbi } from "@/lib/abi";
import { txUrl } from "@/lib/config";
import { explainError } from "@/lib/errors";
import { formatMoney, formatTime, plural } from "@/lib/format";
import { saveFile, toCsv } from "@/lib/import";

export default function PayrollDetailPage() {
  const { id: param } = useParams<{ id: string }>();
  const vault = useVault();
  const id = /^\d{1,9}$/.test(param) && Number(param) < vault.batchCount ? Number(param) : null;
  const loaded = useBatch(vault.address, id);
  const listed = useListedBatch(vault.address, vault.batchCount, id);
  const { payments, isError, refetch } = loaded;
  const batch = loaded.batch ?? (isError ? null : listed);

  if (id === null) {
    return <Empty title="This payroll does not exist here" action={<ButtonLink href="/app/payroll">All payrolls</ButtonLink>}>It may belong to another of your organizations.</Empty>;
  }
  // The title is known before the payroll is loaded, so it can travel here from the row that was clicked.
  return (
    <>
      <PageHeader title={`Payroll ${id + 1}`} morph={`payroll-${id}`}>{batch ? `${plural(batch.size, "person", "people")}, submitted ${formatTime(batch.submittedAt)}` : "\u00a0"}</PageHeader>
      {batch ? <Detail key={id} batch={batch} payments={payments} /> : isError ? <Empty title="BNB testnet did not answer" action={<Button onClick={() => void refetch()}>Try again</Button>}>This payroll could not be loaded.</Empty> : <><div className={`panel mb-12 flex flex-col justify-between p-6 sm:p-10 ${VERDICT_HEIGHT}`}><span className="skeleton h-14 w-3/5" /><span className="skeleton h-14 w-44 rounded-full" /></div><Loading /></>}
    </>
  );
}

function Detail({ batch, payments }: { batch: Batch; payments: readonly Payment[] }) {
  const vault = useVault();
  const { run, isBusy } = useOperations();
  const { nameOf } = useAddressBook();
  const { outcome } = useOutcome(vault.address, batch);
  const { open } = useFigures();
  const { account } = useWorkspace();
  const [confirm, setConfirm] = useState<"pay" | "cancel" | "save" | null>(null);
  const isPending = batch.status === "pending";
  const canAct = vault.role !== "former";
  const paidOut = batch.status === "executed";
  const people = plural(batch.size, "person", "people");

  // Paying and checking again replace the answer. If its headline is scrolled away by then, bring it back.
  const answer = `${batch.verdict.approved}-${batch.status}`;
  const top = useRef<HTMLDivElement>(null);
  const shown = useRef(answer);
  useEffect(() => {
    if (shown.current === answer) return;
    shown.current = answer;
    if (top.current && top.current.getBoundingClientRect().top < 88) top.current.scrollIntoView();
  }, [answer]);

  const call = (title: string, functionName: "executeBatch" | "cancelBatch" | "reevaluateBatch") => {
    setConfirm(null);
    void run(title, ({ send }) => send(title, { address: vault.address, abi: vaultAbi, functionName, args: [BigInt(batch.id)] }), { vault: vault.address, batchId: batch.id });
  };

  return (
    <>
      <div ref={top}><Verdict key={answer} vault={vault.address} batch={batch} /></div>

      {outcome === "nothing-paid" && canAct && <ButtonLink href="/app/payroll/new" className="mt-6">Prepare a new payroll</ButtonLink>}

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
            {paidOut && open && payments.length > 0 && (vault.role === "owner" || batch.manager === account) && <Button variant="quiet" className="-my-3 -mr-3" onClick={() => setConfirm("save")}>Save as CSV</Button>}
          </div>
          <ul className="rows">
            {payments.length === 0 && Array.from({ length: batch.size }, (_, i) => (
              <li key={i} aria-hidden="true" className="flex min-h-15 items-center justify-between gap-5 border-b border-line py-3"><span className="grid flex-1 gap-2.5"><span className="skeleton h-4 w-32" /><span className="skeleton h-3 w-24" /></span><span className="skeleton h-5 w-20" /></li>
            ))}
            {payments.map((p) => {
              const name = nameOf(p.contributor);
              return (
                <li key={p.contributor} className="flex min-h-18 items-center justify-between gap-4 border-b border-line py-3">
                  <AddressMark address={p.contributor} />
                  <span className="min-w-0 flex-1">{name ? <><span className="block truncate font-medium">{name}</span><AddressLink address={p.contributor} className="text-sm text-ash" /></> : <AddressLink address={p.contributor} className="font-medium" />}</span>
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
      <SaveDialog open={confirm === "save"} onClose={() => setConfirm(null)} batch={batch} payments={payments} />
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

function SaveDialog({ open, onClose, batch, payments }: { open: boolean; onClose: () => void; batch: Batch; payments: readonly Payment[] }) {
  const vault = useVault();
  const { nameOf } = useAddressBook();
  const { data } = useBatchTransactions(vault.address, batch);
  const read = useReadAmounts();
  const [problem, setProblem] = useState<string | null>(null);
  const [reading, setReading] = useState(false);

  const save = async () => {
    setProblem(null);
    setReading(true);
    try {
      const paid = await read(payments.map((p) => p.paid), vault.address);
      const rows = payments.map((p, i) => [nameOf(p.contributor) ?? "", p.contributor, formatMoney(paid[i]!).replaceAll(",", ""), new Date(batch.closedAt * 1000).toISOString(), data?.closed ?? ""]);
      saveFile(`payroll-${batch.id + 1}.csv`, "text/csv;charset=utf-8", toCsv([["Name", "Wallet", "Paid in cUSDC", "Paid at (UTC)", "Transaction"], ...rows]));
      onClose();
    } catch (e) {
      setProblem(explainError(e));
    } finally {
      setReading(false);
    }
  };
  return (
    <Dialog open={open} onClose={onClose} title="Save as CSV">
      <p className="text-ash">The file holds every salary in this payroll as plain text. Encryption does not protect it once it leaves this page, so keep it somewhere only the right people can open.</p>
      {problem && <p role="alert" className="mt-4 text-sm text-flame">{problem}</p>}
      <div className="mt-6 flex flex-wrap gap-3">
        <Button disabled={reading} onClick={() => void save()}>{reading ? "Reading the amounts" : "Save CSV file"}</Button>
        <Button variant="secondary" onClick={onClose}>Not now</Button>
      </div>
    </Dialog>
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
      <div className="mt-6"><Notice>Anyone can see these facts and the addresses in this payroll. Nobody can see an amount without permission.</Notice></div>
    </section>
  );
}
