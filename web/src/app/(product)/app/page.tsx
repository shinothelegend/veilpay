"use client";

import { motion } from "motion/react";
import { useState } from "react";
import { BatchList } from "@/components/payroll/batch-list";
import { useVaultName } from "@/components/shell";
import { BudgetDialog, FundDialog, WithdrawDialog } from "@/components/treasury-dialogs";
import { Art } from "@/components/ui/art";
import { Button, ButtonLink } from "@/components/ui/button";
import { CostChart } from "@/components/ui/cost-chart";
import { Figure } from "@/components/ui/figure";
import { Light } from "@/components/ui/light";
import { Empty, Loading, Notice } from "@/components/ui/parts";
import { Seal } from "@/components/ui/seal";
import { useFigure, useFigureList } from "@/hooks/use-figures";
import { RECENT, useBatches, useRoster } from "@/hooks/use-payroll";
import { isSet, useVault } from "@/hooks/use-workspace";
import { formatMoney, formatTime } from "@/lib/format";

export default function OverviewPage() {
  const vault = useVault();
  const vaultName = useVaultName();
  const { batches, isPending: batchesLoading, isError: batchesFailed } = useBatches(vault.address, vault.batchCount, RECENT);
  const { contributors, isSuccess: rosterLoaded } = useRoster(vault.address);
  const [dialog, setDialog] = useState<"fund" | "withdraw" | "budget" | null>(null);
  const isOwner = vault.role === "owner";
  const close = () => setDialog(null);
  const treasury = useFigure(vault.treasury, vault.address);

  const setup = [
    { done: isSet(vault.treasury), title: "Add funds", text: "Shield test USDC and move it to your treasury.", action: () => setDialog("fund") },
    { done: vault.cycle > 0, title: "Set a spending limit", text: "Encrypted. The contract checks every payroll against it.", action: () => setDialog("budget") },
    { done: contributors.length > 0, title: "Add contributors", text: "The people you pay, by wallet address.", href: "/app/contributors" },
    { done: vault.batchCount > 0, title: "Run your first payroll", text: "Encrypt the amounts, check them, pay.", href: "/app/payroll/new" },
  ];
  const next = setup.findIndex((step) => !step.done);
  const showSetup = isOwner && rosterLoaded && next !== -1;

  return (
    <>
      <h1 className="sr-only">Overview of {vaultName(vault.address)}</h1>
      {vault.role === "former" && <div className="mb-8"><Notice tone="flame">This wallet no longer has a role in this organization. You can look, but not act.</Notice></div>}

      <section aria-labelledby="treasury-heading" className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <div className="panel flex min-h-[23rem] flex-col justify-between overflow-hidden p-6 sm:min-h-[27rem] sm:p-10">
          <Light tone={treasury.state === "open" ? "volt" : "ice"} />
          <Art name={isSet(vault.treasury) ? "jar" : "empty"} priority className="absolute top-3 right-2 w-28 sm:top-0 sm:right-6 sm:w-48" sizes="256px" />
          <h2 id="treasury-heading" className="type-title relative text-xl">Treasury</h2>
          <div className="relative">
          <p className="text-[clamp(2.75rem,7.4vw,6.25rem)] leading-none"><Figure handle={vault.treasury} contract={vault.address} className="type-wide!" /></p>
          <p className="mt-2 text-xl font-medium">cUSDC</p>
          <div className="mt-7 flex flex-wrap gap-3">
            {!showSetup && vault.role !== "former" && <ButtonLink href="/app/payroll/new">New payroll</ButtonLink>}
            {isOwner && (!showSetup || next > 0) && <Button variant="bone" onClick={() => setDialog("fund")}>Add funds</Button>}
            {isOwner && isSet(vault.treasury) && <Button variant="ink" onClick={() => setDialog("withdraw")}>Withdraw</Button>}
          </div>
          </div>
        </div>
        <BudgetPanel onEdit={isOwner ? () => setDialog("budget") : undefined} />
      </section>

      {showSetup && (
        <section aria-labelledby="setup-heading" className="mt-14">
          <h2 id="setup-heading" className="type-title text-2xl">Get ready to pay</h2>
          <ol className="rows mt-5">
            {setup.map((step, i) => (
              <li key={step.title} className={`flex flex-wrap items-center gap-x-5 gap-y-3 border-b border-line py-4 ${step.done ? "text-ash" : ""}`}>
                <span aria-hidden="true" className={`grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold ${step.done ? "bg-pressed" : i === next ? "lit-volt" : "border border-line"}`}>
                  {step.done ? <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.25"><path d="M3 8.500l3.500 3.500L13 4.500" /></svg> : i + 1}
                </span>
                <div className="min-w-48 flex-1">
                  <p className="font-semibold">{step.title}{step.done && <span className="sr-only"> (done)</span>}</p>
                  <p className="text-sm text-ash">{step.text}</p>
                </div>
                {!step.done && (step.href
                  ? <ButtonLink href={step.href} variant={i === next ? "primary" : "secondary"}>{step.title}</ButtonLink>
                  : <Button variant={i === next ? "primary" : "secondary"} onClick={step.action}>{step.title}</Button>)}
              </li>
            ))}
          </ol>
        </section>
      )}

      {isOwner && vault.batchCount > 1 && <PayrollCosts />}

      <section aria-labelledby="recent-heading" className="mt-16">
        <div className="mb-5 flex items-baseline justify-between gap-6">
          <h2 id="recent-heading" className="type-title text-2xl">Recent payrolls</h2>
          {vault.batchCount > 5 && <ButtonLink href="/app/payroll" variant="quiet">View all {vault.batchCount}</ButtonLink>}
        </div>
        {vault.batchCount === 0
          ? <Empty art="empty" title="No payrolls yet">Once you submit one, its status and encrypted total show up here.</Empty>
          : batchesFailed && batches.length === 0 ? <Notice tone="flame">BNB testnet did not answer. The list reloads by itself in a few seconds.</Notice>
          : batchesLoading ? <Loading rows={Math.min(vault.batchCount, 5)} /> : <BatchList vault={vault.address} batches={batches} />}
      </section>

      <FundDialog open={dialog === "fund"} onClose={close} />
      <WithdrawDialog open={dialog === "withdraw"} onClose={close} />
      <BudgetDialog open={dialog === "budget"} onClose={close} />
    </>
  );
}

/** What the last payrolls cost, for the owner. A payroll that failed its check at payment counts as zero. */
function PayrollCosts() {
  const vault = useVault();
  const { batches } = useBatches(vault.address, vault.batchCount, 12);
  const executed = batches.filter((b) => b.status === "executed").toReversed();
  const values = useFigureList(executed.flatMap((b) => [{ handle: b.total, contract: vault.address }, { handle: b.verdict.approved, contract: vault.address }]));
  if (executed.length < 2) return null;
  const costs = executed.map((b, i) => {
    const total = values[i * 2], approved = values[i * 2 + 1];
    return { id: String(b.id), name: `Payroll ${b.id + 1}`, when: formatTime(b.closedAt), href: `/app/payroll/${b.id}`, value: approved === false ? 0n : approved === true && typeof total === "bigint" ? total : null };
  });
  return <section className="mt-4"><CostChart title="What payroll cost" total={`cUSDC in the last ${executed.length} payrolls`} costs={costs} seal={executed.at(-1)!.total} /></section>;
}

function BudgetPanel({ onEdit }: { onEdit?: () => void }) {
  const vault = useVault();
  const limit = useFigure(vault.limit, vault.address);
  const spent = useFigure(vault.spent, vault.address);
  const known = typeof limit.value === "bigint" && typeof spent.value === "bigint" ? { limit: limit.value, spent: spent.value } : null;
  const share = known && known.limit > 0n ? Math.min(1, Number((known.spent * 10_000n) / known.limit) / 10_000) : 0;
  const left = known ? (known.limit > known.spent ? known.limit - known.spent : 0n) : null;

  return (
    <div className="panel flex flex-col p-6 sm:p-8">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="type-title text-xl">Spending limit{vault.cycle > 0 && `, cycle ${vault.cycle}`}</h2>
        {onEdit && vault.cycle > 0 && <Button variant="quiet" className="-my-3 -mr-3" onClick={onEdit}>Change</Button>}
      </div>
      {vault.cycle === 0 ? (
        <>
          <p className="mt-3 text-ash">No limit yet. Payroll cannot run until the owner sets one.</p>
        </>
      ) : (
        <>
          <div className="mt-7 flex h-14 min-w-0 items-center overflow-hidden rounded-2xl bg-pressed" role="img" aria-label={known ? `${Math.round(share * 100)} percent of the limit is spent` : "Spending is encrypted"}>
            {!known && <Seal handle={vault.limit} bars={63} className="mx-auto text-4xl text-ice/45" />}
            <motion.div className={`h-full rounded-2xl ${share >= 1 ? "lit-ember" : "lit-volt"}`} initial={false} animate={{ width: `${share * 100}%` }} />
          </div>
          <dl className="mt-auto grid gap-3.5 pt-8">
            <div className="flex items-center justify-between gap-4"><dt className="text-ash">Spent this cycle</dt><dd className="text-lg"><Figure handle={vault.spent} contract={vault.address} /></dd></div>
            <div className="flex items-center justify-between gap-4"><dt className="text-ash">Limit</dt><dd className="text-lg"><Figure handle={vault.limit} contract={vault.address} /></dd></div>
            {left !== null && <div className="flex items-center justify-between gap-4 border-t border-line pt-3"><dt className="font-semibold">Left to spend</dt><dd className="type-figure text-lg font-semibold">{formatMoney(left)}</dd></div>}
          </dl>
          {vault.role !== "owner" && <p className="mt-5 text-sm text-ash">Only the owner can read these figures. You see whether a payroll fits, not by how much.</p>}
        </>
      )}
    </div>
  );
}
