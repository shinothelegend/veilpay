"use client";

import { useParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Figure } from "@/components/ui/figure";
import { Light } from "@/components/ui/light";
import { AddressLink, Empty, Loading, Notice } from "@/components/ui/parts";
import { Seal } from "@/components/ui/seal";
import { useFigure, useFigures } from "@/hooks/use-figures";
import { useIncomeProof, type IncomeProof } from "@/hooks/use-income";
import { useAddressBook } from "@/hooks/use-payroll";
import { useWorkspace } from "@/hooks/use-workspace";
import { INCOME_PROOF } from "@/lib/config";
import { formatMoney, formatTime, plural } from "@/lib/format";

/** What a landlord or a bank opens: a yes or a no, and nothing that shows the salary. */
export default function ProofPage() {
  const { id } = useParams<{ id: string }>();
  const number = /^\d{1,9}$/.test(id) ? Number(id) : null;
  const { proof, isLoading, refetch, error } = useIncomeProof(number);
  if (proof) return <Certificate proof={proof} />;
  if (isLoading) return <Loading rows={4} />;
  const missing = number === null || !INCOME_PROOF || /UnknownProof/.test(error?.message ?? "");
  return missing
    ? <Empty title="No such proof" art="empty" action={<ButtonLink href="/pay">My payslips</ButtonLink>}>Check the link with the person who sent it.</Empty>
    : <Empty title="BNB testnet did not answer" action={<Button onClick={() => void refetch()}>Try again</Button>}>This proof could not be loaded.</Empty>;
}

function Certificate({ proof }: { proof: IncomeProof }) {
  const { account } = useWorkspace();
  const { unlock, isUnlocking } = useFigures();
  const employer = useAddressBook().nameOf(proof.vault);
  const holds = useFigure(proof.holds, INCOME_PROOF!);
  const minimum = useFigure(proof.minimum, INCOME_PROOF!);
  const [arrives] = useState(holds.state !== "open");
  const [copied, setCopied] = useState(false);
  const mine = account === proof.contributor;
  const open = holds.state === "open" && minimum.state === "open";
  const yes = holds.value === true;
  const copy = () => void navigator.clipboard.writeText(window.location.href).then(() => setCopied(true), () => undefined);

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <ButtonLink href="/pay/proofs" variant="quiet" className="-ml-3">All proofs</ButtonLink>
        {mine && <Button variant="secondary" onClick={copy}>{copied ? "Link copied" : "Copy the link"}</Button>}
      </div>
      <section aria-labelledby="answer" className="panel grid min-h-[25rem] grid-cols-[minmax(0,1fr)] overflow-hidden">
        <Light tone={holds.state === "denied" ? null : "ice"} />
        {open ? (
          <div className={`grain relative flex flex-col justify-between gap-12 p-6 sm:p-10 ${arrives ? "flood" : ""} ${yes ? "on-volt lit-volt" : "lit-ember"}`}>
            <h1 id="answer" className="type-wide text-[clamp(2.25rem,5.4vw,4.75rem)]">{yes ? "Yes. Paid at least" : "No. Not paid"} <span className="block">{formatMoney(minimum.value as bigint)} cUSDC{yes ? "." : ""}</span></h1>
            <p className="max-w-xl text-lg font-medium">{yes ? `The total of ${plural(proof.payrolls, "payroll")} reaches this amount. The contract added them up without decrypting them.` : `The total of ${plural(proof.payrolls, "payroll")} is below this amount.`} The exact pay is not part of this proof.</p>
          </div>
        ) : (
          <div className="relative flex flex-col p-6 sm:p-10">
            <Seal handle={proof.holds} bars={42} working={holds.state === "opening" || minimum.state === "opening"} className={`max-w-full overflow-hidden text-6xl sm:text-7xl ${holds.state === "denied" ? "text-edge" : "text-ice"}`} />
            <h1 id="answer" className="type-wide mt-auto pt-10 text-[clamp(1.875rem,4vw,3.25rem)]">{holds.state === "denied" ? "This proof is not for this wallet" : holds.state === "sealed" ? "A proof of income" : holds.state === "failed" || minimum.state === "failed" ? "The answer could not be read" : "Reading the answer"}</h1>
            <p className="mt-3 max-w-xl text-lg text-mist">{holds.state === "denied" ? "Only the person who made it and the person it was made for can read it." : holds.state === "sealed" ? "Sign once to read the amount and the answer. The signature is free." : holds.state === "failed" || minimum.state === "failed" ? "It may still be computing, or Zama's relayer did not answer." : "Zama's network is computing it and decrypting it for your wallet."}</p>
            {holds.state === "sealed" && <Button className="mt-7 min-h-14 self-start px-8 text-lg!" disabled={isUnlocking} onClick={() => void unlock()}>{isUnlocking ? "Sign in your wallet" : "Read the answer"}</Button>}
            {(holds.state === "failed" || minimum.state === "failed") && <Button variant="secondary" className="mt-6 self-start" onClick={() => { holds.retry(); minimum.retry(); }}>Try again</Button>}
          </div>
        )}
      </section>

      <dl className="panel mt-4 grid px-6 py-2 sm:px-10">
        <Row label="Paid to">{mine ? "You, " : ""}<AddressLink address={proof.contributor} /></Row>
        <Row label="Paid by">{employer && `${employer}, `}<AddressLink address={proof.vault} /></Row>
        <Row label="Counts">{plural(proof.payrolls, "payroll")}, {proof.from === proof.until ? `paid ${formatTime(proof.from)}` : `paid from ${formatTime(proof.from)} to ${formatTime(proof.until)}`}</Row>
        <Row label="At least"><Figure handle={proof.minimum} contract={INCOME_PROOF!} bars={16} /></Row>
        <Row label="Made for">{account === proof.verifier ? "You, " : ""}<AddressLink address={proof.verifier} /></Row>
        <Row label="Made on">{formatTime(proof.createdAt)}, by contract <AddressLink address={INCOME_PROOF!} /></Row>
      </dl>
      {!mine && holds.state !== "denied" && <div className="mt-4"><Notice>Ask the employer whether the “Paid by” address is theirs. Anyone can open an organization and pay a wallet from it.</Notice></div>}
    </>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-x-6 gap-y-0.5 border-b border-line py-4 last:border-0 sm:grid-cols-[11rem_minmax(0,1fr)]">
      <dt className="text-ash">{label}</dt>
      <dd className="min-w-0 font-medium">{children}</dd>
    </div>
  );
}
