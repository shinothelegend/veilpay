"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { decodeEventLog } from "viem";
import { BudgetDialog } from "@/components/treasury-dialogs";
import { Button, ButtonLink } from "@/components/ui/button";
import { Light } from "@/components/ui/light";
import { Empty, Loading, Notice, PageHeader } from "@/components/ui/parts";
import { useFigures } from "@/hooks/use-figures";
import { useOperations } from "@/hooks/use-operations";
import { useAddressBook, useRoster } from "@/hooks/use-payroll";
import { isSet, useVault } from "@/hooks/use-workspace";
import { vaultAbi } from "@/lib/abi";
import { MAX_BATCH_SIZE } from "@/lib/config";
import { formatMoney, parseMoney, plural, shortAddress } from "@/lib/format";

export default function NewPayrollPage() {
  const vault = useVault();
  const router = useRouter();
  const { contributors, isPending } = useRoster(vault.address);
  const { nameOf } = useAddressBook();
  const { run, isBusy, current } = useOperations();
  const { open: revealed } = useFigures();
  // Amounts live in component state only. They are never stored or logged, and are gone when you leave.
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [showBudget, setShowBudget] = useState(false);

  const active = contributors.filter((c) => c.active);
  const filled = active.filter((c) => (amounts[c.address] ?? "").trim() !== "");
  const invalid = filled.filter((c) => parseMoney(amounts[c.address]!) === null);
  const payees = filled.flatMap((c) => {
    const amount = parseMoney(amounts[c.address]!);
    return amount === null ? [] : [{ address: c.address, amount }];
  });
  const total = payees.reduce((sum, p) => sum + p.amount, 0n);
  const tooMany = filled.length > MAX_BATCH_SIZE;
  const ready = payees.length > 0 && invalid.length === 0 && !tooMany && vault.cycle > 0 && vault.role !== "former";

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    const id = await run("Submit payroll", async ({ encrypt, send }) => {
      const { handles, proof } = await encrypt(`Encrypting ${plural(payees.length, "amount")}`, vault.address, payees.map((p) => p.amount));
      const receipt = await send("Submit encrypted payroll", {
        address: vault.address, abi: vaultAbi, functionName: "submitBatch", args: [payees.map((p) => p.address), handles, proof],
      });
      for (const log of receipt.logs) {
        try {
          const event = decodeEventLog({ abi: vaultAbi, data: log.data, topics: log.topics });
          if (event.eventName === "BatchSubmitted") return Number(event.args.batchId);
        } catch {
          // FHEVM and token events.
        }
      }
      return null;
    }, { vault: vault.address });
    if (id !== undefined) router.push(id === null ? "/app/payroll" : `/app/payroll/${id}`);
  };

  if (isPending) return <><PageHeader title="New payroll" /><Loading rows={5} /></>;
  if (active.length === 0) {
    return (
      <>
        <PageHeader title="New payroll" />
        <Empty art="people" title="Nobody to pay yet" action={vault.role === "owner" && <ButtonLink href="/app/contributors">Add contributors</ButtonLink>}>
          {vault.role === "owner" ? "Add the people you pay first." : "The owner has to add contributors first."}
        </Empty>
      </>
    );
  }

  const encrypting = isBusy && current?.title === "Submit payroll";
  return (
    <form onSubmit={submit}>
      <PageHeader title="New payroll">Enter an amount for everyone you want to pay. Leave the others empty.</PageHeader>
      {vault.cycle === 0 && (
        <div className="mb-8">
          <Notice tone="volt" action={vault.role === "owner" && <Button onClick={() => setShowBudget(true)}>Set a spending limit</Button>}>
            {vault.role === "owner" ? "The Budget Guard needs a spending limit before it can check a payroll." : "The owner has to set a spending limit before payroll can run."}
          </Notice>
        </div>
      )}
      <div className="grid gap-x-5 gap-y-5 lg:grid-cols-[minmax(0,1fr)_23rem]">
        <ul className="rows self-start" aria-label="Contributors">
          {active.map((c) => {
            const value = amounts[c.address] ?? "";
            const bad = value.trim() !== "" && parseMoney(value) === null;
            const name = nameOf(c.address);
            return (
              <li key={c.address} className="grid grid-cols-[minmax(0,1fr)_minmax(9rem,12rem)] items-center gap-5 border-b border-line py-3.5">
                <label htmlFor={`pay-${c.address}`} className="min-w-0 cursor-text">
                  <span className="block truncate font-semibold">{name ?? shortAddress(c.address)}</span>
                  {name && <span className="type-narrow text-sm text-ash">{shortAddress(c.address)}</span>}
                </label>
                <div>
                  <input
                    id={`pay-${c.address}`} className="field type-figure text-right text-lg" inputMode="decimal" autoComplete="off" placeholder="0.00" disabled={isBusy}
                    value={value} onChange={(e) => setAmounts((a) => ({ ...a, [c.address]: e.target.value }))} aria-invalid={bad} aria-describedby={bad ? `pay-${c.address}-error` : undefined}
                  />
                  {bad && <p id={`pay-${c.address}-error`} className="mt-1.5 text-right text-sm text-flame">Not a valid amount</p>}
                </div>
              </li>
            );
          })}
        </ul>

        <aside className="panel self-start overflow-hidden p-6 lg:sticky lg:top-24" aria-label="Summary">
          <Light tone={ready ? "volt" : null} className="opacity-40" />
          <dl className="relative grid gap-4">
            <div className="flex justify-between gap-4"><dt className="text-ash">People</dt><dd className="type-figure">{payees.length} of {MAX_BATCH_SIZE} at most</dd></div>
            <div><dt className="text-ash">Total</dt><dd className="type-figure mt-1 text-5xl font-semibold break-all">{formatMoney(total)}</dd></div>
          </dl>
          {tooMany && <p className="mt-4 text-sm text-flame">One payroll holds {MAX_BATCH_SIZE} people. Submit the rest in a second one.</p>}
          {!isSet(vault.treasury) && <p className="mt-4 text-sm text-ash">The treasury is empty, so this payroll will not be approved until the owner adds funds.</p>}
          <Button type="submit" disabled={!ready || isBusy} className="relative mt-7 min-h-14 w-full text-lg!">{encrypting ? "Working" : "Encrypt and submit"}</Button>
          <div className="relative mt-5 grid gap-2 text-sm text-[#d3d8db]">
            <p>Submitting does not pay anyone. The contract adds up the encrypted amounts and checks them against the limit. You confirm the payment next.</p>
            {vault.role !== "owner" && <p>The owner of this organization, {shortAddress(vault.owner)}, can read every amount you submit here.</p>}
            {!revealed && <p>You will sign once more to read the result.</p>}
          </div>
        </aside>
      </div>
      <BudgetDialog open={showBudget} onClose={() => setShowBudget(false)} />
    </form>
  );
}
