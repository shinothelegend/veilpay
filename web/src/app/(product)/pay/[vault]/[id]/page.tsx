"use client";

import { useParams } from "next/navigation";
import { ViewTransition } from "react";
import { useVaultName } from "@/components/shell";
import { Button, ButtonLink } from "@/components/ui/button";
import { Figure } from "@/components/ui/figure";
import { Empty, Field, Loading } from "@/components/ui/parts";
import { Wordmark } from "@/components/ui/seal";
import { useFigure, useFigures } from "@/hooks/use-figures";
import { useAddressBook, useBatchTransactions, usePayslips } from "@/hooks/use-payroll";
import { useWorkspace } from "@/hooks/use-workspace";
import { formatTime } from "@/lib/format";

/** One payslip, laid out to be printed or saved as a PDF. It is made in the browser from what this wallet may read. */
export default function PayslipPage() {
  const { vault, id } = useParams<{ vault: string; id: string }>();
  const { account, employers } = useWorkspace();
  const { payslips, isLoading, error, refetch } = usePayslips(employers, account);
  const slip = payslips.find((s) => s.vault.toLowerCase() === vault.toLowerCase() && String(s.batch.id) === id);

  if (slip) return <Slip {...slip} account={account!} />;
  if (isLoading) return <Loading rows={5} />;
  if (error) return <Empty title="BNB testnet did not answer" action={<Button onClick={refetch}>Try again</Button>}>This payslip could not be loaded.</Empty>;
  return <Empty title="No such payslip" art="empty" action={<ButtonLink href="/pay">All payslips</ButtonLink>}>This wallet was not paid in that payroll.</Empty>;
}

function Slip({ vault, batch, payment, account }: ReturnType<typeof usePayslips>["payslips"][number] & { account: string }) {
  const vaultName = useVaultName();
  const { nameOf, setName } = useAddressBook();
  const { data, isPending: isLooking } = useBatchTransactions(vault, batch);
  const { unlock, isUnlocking, covers } = useFigures();
  const paid = useFigure(payment.paid, vault);
  const isOpen = paid.state === "open";
  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <ButtonLink href="/pay" variant="quiet" className="-ml-3">All payslips</ButtonLink>
        {covers(vault)
          ? <Button disabled={!isOpen} onClick={() => window.print()}>Print or save as PDF</Button>
          : <Button disabled={isUnlocking} onClick={() => void unlock()}>{isUnlocking ? "Sign in your wallet" : "Show the amount"}</Button>}
      </div>

      <article className="slip lit-bone overflow-hidden rounded-panel p-6 sm:p-12">
        <div className="flex flex-col-reverse gap-x-6 gap-y-8 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h1 className="type-title text-2xl sm:text-3xl"><ViewTransition name={`slip-${vault}-${batch.id}`} share="morph" default="none"><span className="inline-block">{vaultName(vault)}</span></ViewTransition></h1>
            <p className="mt-1 text-lg">Payslip, {formatTime(batch.closedAt)}</p>
          </div>
          <Wordmark className="slip-mark text-lg" />
        </div>
        <p className="mt-14 font-medium sm:mt-20">Paid to you</p>
        <p className="flex min-h-[1.2em] flex-wrap items-baseline gap-x-4 text-[clamp(2.75rem,9vw,6.5rem)] leading-none"><Figure handle={payment.paid} contract={vault} className="type-wide! slip-figure" /><span className="text-xl font-medium">cUSDC</span></p>
        {isOpen && paid.value === 0n && <p className="mt-3 max-w-md font-medium">Nothing was paid. This payroll did not pass its budget check.</p>}
        <dl className="mt-12 grid border-t border-graphite/25 text-[0.9375rem]">
          <Row label="Paid to" value={account} />
          <Row label="Paid by contract" value={vault} />
          <Row label="Payroll" value={String(batch.id + 1)} />
          <Row label="Transaction" value={data?.closed ?? (isLooking ? "Looking it up" : "This node could not find it")} />
          <Row label="Network" value="BNB Smart Chain testnet. Test tokens without value." />
        </dl>
        <p className="mt-6 max-w-2xl text-sm">{isOpen && "Decrypted by the wallet it was paid to. "}The transaction proves to anyone that this wallet was in the payroll. It does not show the amount.</p>
      </article>

      <form key={vault} className="mt-8 max-w-md print:hidden" onSubmit={(e) => e.preventDefault()}>
        <Field id="employer" label="Employer's name" hint="Printed on this payslip. Saved in this browser only.">
          <input id="employer" className="field" defaultValue={nameOf(vault) ?? ""} onChange={(e) => setName(vault, e.target.value)} maxLength={60} autoComplete="organization" />
        </Field>
      </form>
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-x-6 gap-y-0.5 border-b border-graphite/25 py-3 sm:grid-cols-[11rem_minmax(0,1fr)]">
      <dt className="font-medium">{label}</dt>
      <dd className="type-narrow break-all max-sm:text-sm">{value}</dd>
    </div>
  );
}
