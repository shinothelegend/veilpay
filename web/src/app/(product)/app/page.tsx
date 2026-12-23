"use client";

import { motion } from "motion/react";
import { useState } from "react";
import { BatchList } from "@/components/payroll/batch-list";
import { useVaultName } from "@/components/shell";
import { BudgetDialog, FundDialog, WithdrawDialog } from "@/components/treasury-dialogs";
import { Button, ButtonLink } from "@/components/ui/button";
import { Figure } from "@/components/ui/figure";
import { Empty, Loading, Notice } from "@/components/ui/parts";
import { useFigure } from "@/hooks/use-figures";
import { useBatches, useRoster } from "@/hooks/use-payroll";
import { isSet, useVault } from "@/hooks/use-workspace";
import { formatMoney } from "@/lib/format";

export default function OverviewPage() {
  const vault = useVault();
  const vaultName = useVaultName();
  const { batches, isPending: batchesLoading } = useBatches(vault.address, vault.batchCount, 5);
  const { contributors, isPending: rosterLoading } = useRoster(vault.address);
  const [dialog, setDialog] = useState<"fund" | "withdraw" | "budget" | null>(null);
  const isOwner = vault.role === "owner";
  const close = () => setDialog(null);

  const setup = [
    { done: isSet(vault.treasury), title: "Add funds", text: "Shield test USDC and move it to your treasury.", action: () => setDialog("fund") },
    { done: vault.cycle > 0, title: "Set a spending limit", text: "Encrypted. The contract checks every payroll against it.", action: () => setDialog("budget") },
    { done: contributors.length > 0, title: "Add contributors", text: "The people you pay, by wallet address.", href: "/app/contributors" },
    { done: vault.batchCount > 0, title: "Run your first payroll", text: "Encrypt the amounts, check them, pay.", href: "/app/payroll/new" },
  ];
  const next = setup.findIndex((step) => !step.done);
  const showSetup = isOwner && !rosterLoading && next !== -1;

  return (
    <>
      <h1 className="sr-only">Overview of {vaultName(vault.address)}</h1>
      {vault.role === "former" && <div className="mb-8"><Notice tone="flame">This wallet no longer has a role in this organization. You can look, but not act.</Notice></div>}

      <section aria-labelledby="treasury-heading" className="grid gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div>
          <h2 id="treasury-heading" className="font-semibold text-ash">Treasury</h2>
          <p className="mt-3 flex min-h-[1.2em] flex-wrap items-baseline gap-x-4 text-[clamp(2.5rem,6.2vw,4.75rem)] leading-none">
            <Figure handle={vault.treasury} contract={vault.address} className="font-semibold" />
            <span className="text-lg text-ash">cUSDC</span>
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            {!showSetup && vault.role !== "former" && <ButtonLink href="/app/payroll/new">New payroll</ButtonLink>}
            {isOwner && (!showSetup || next > 0) && <Button variant="secondary" onClick={() => setDialog("fund")}>Add funds</Button>}
            {isOwner && isSet(vault.treasury) && <Button variant="quiet" onClick={() => setDialog("withdraw")}>Withdraw</Button>}
          </div>
        </div>
        <BudgetPanel onEdit={isOwner ? () => setDialog("budget") : undefined} />
      </section>

      {showSetup && (
        <section aria-labelledby="setup-heading" className="mt-16">
          <h2 id="setup-heading" className="type-title text-2xl">Get ready to pay</h2>
          <ol className="mt-5 border-t border-line">
            {setup.map((step, i) => (
              <li key={step.title} className={`flex flex-wrap items-center gap-x-5 gap-y-3 border-b border-line py-4 ${step.done ? "text-ash" : ""}`}>
                <span aria-hidden="true" className={`grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold ${step.done ? "bg-pressed" : i === next ? "bg-volt text-graphite" : "border border-line"}`}>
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

      <section aria-labelledby="recent-heading" className="mt-16">
        <div className="mb-5 flex items-baseline justify-between gap-6">
          <h2 id="recent-heading" className="type-title text-2xl">Recent payrolls</h2>
          {vault.batchCount > 5 && <ButtonLink href="/app/payroll" variant="quiet">View all {vault.batchCount}</ButtonLink>}
        </div>
        {vault.batchCount === 0
          ? <Empty title="No payrolls yet">Once you submit one, its status and encrypted total show up here.</Empty>
          : batchesLoading ? <Loading /> : <BatchList vault={vault.address} batches={batches} />}
      </section>

      <FundDialog open={dialog === "fund"} onClose={close} />
      <WithdrawDialog open={dialog === "withdraw"} onClose={close} />
      <BudgetDialog open={dialog === "budget"} onClose={close} />
    </>
  );
}

function BudgetPanel({ onEdit }: { onEdit?: () => void }) {
  const vault = useVault();
  const limit = useFigure(vault.limit, vault.address);
  const spent = useFigure(vault.spent, vault.address);
  const known = typeof limit.value === "bigint" && typeof spent.value === "bigint" ? { limit: limit.value, spent: spent.value } : null;
  const share = known && known.limit > 0n ? Math.min(1, Number((known.spent * 10_000n) / known.limit) / 10_000) : 0;
  const left = known ? (known.limit > known.spent ? known.limit - known.spent : 0n) : null;

  return (
    <div className="border-t border-line pt-6 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-10">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="font-semibold text-ash">Spending limit{vault.cycle > 0 && `, cycle ${vault.cycle}`}</h2>
        {onEdit && vault.cycle > 0 && <Button variant="quiet" className="-my-3" onClick={onEdit}>Change</Button>}
      </div>
      {vault.cycle === 0 ? (
        <>
          <p className="mt-3 text-ash">No limit yet. Payroll cannot run until the owner sets one.</p>
        </>
      ) : (
        <>
          <div className="mt-5 h-3 overflow-hidden bg-pressed" role="img" aria-label={known ? `${Math.round(share * 100)} percent of the limit is spent` : "Spending is encrypted"}>
            <motion.div className={share >= 1 ? "h-full bg-flame" : "h-full bg-volt"} initial={false} animate={{ width: `${share * 100}%` }} />
          </div>
          <dl className="mt-5 grid gap-3">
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
