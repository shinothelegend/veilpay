"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { decodeEventLog } from "viem";
import { useConfig } from "wagmi";
import { readContract } from "wagmi/actions";
import { BudgetDialog } from "@/components/treasury-dialogs";
import { Button, ButtonLink } from "@/components/ui/button";
import { Light } from "@/components/ui/light";
import { Dialog } from "@/components/ui/dialog";
import { Empty, Field, Loading, Notice, PageHeader } from "@/components/ui/parts";
import { AddressMark } from "@/components/ui/mark";
import { useFigure, useFigures, useReadAmounts } from "@/hooks/use-figures";
import { useOperations } from "@/hooks/use-operations";
import { useAddressBook, useBatches, useRoster } from "@/hooks/use-payroll";
import { isSet, useVault, useWorkspace } from "@/hooks/use-workspace";
import { vaultAbi } from "@/lib/abi";
import { CHAIN_ID, MAX_BATCH_SIZE } from "@/lib/config";
import { explainError } from "@/lib/errors";
import { formatMoney, parseMoney, plural, shortAddress } from "@/lib/format";
import { readAmounts } from "@/lib/import";

export default function NewPayrollPage() {
  const vault = useVault();
  const router = useRouter();
  const { contributors, isPending, isError, refetch } = useRoster(vault.address);
  const { nameOf } = useAddressBook();
  const { run, isBusy, current } = useOperations();
  const { open: revealed } = useFigures();
  // Amounts live in component state only. They are never stored or logged, and are gone when you leave.
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [showBudget, setShowBudget] = useState(false);
  const [pasting, setPasting] = useState(false);
  const [note, setNote] = useState<{ text: string; lines?: string[]; bad?: boolean } | null>(null);
  // Encrypting and confirming take a while. Whoever moved on to another page stays there.
  const here = useRef(false);
  useEffect(() => {
    here.current = true;
    return () => { here.current = false; };
  }, []);

  const active = contributors.filter((c) => c.active);
  const filled = active.filter((c) => (amounts[c.address] ?? "").trim() !== "");
  const invalid = filled.filter((c) => parseMoney(amounts[c.address]!) === null);
  const payees = filled.flatMap((c) => {
    const amount = parseMoney(amounts[c.address]!);
    return amount === null ? [] : [{ address: c.address, amount }];
  });
  const total = payees.reduce((sum, p) => sum + p.amount, 0n);
  const preview = usePreview(total);
  const tooMany = filled.length > MAX_BATCH_SIZE;
  const ready = payees.length > 0 && invalid.length === 0 && !tooMany && vault.cycle > 0 && vault.role !== "former";

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    const id = await run("Submit payroll", async ({ encrypt, send, link }) => {
      const { handles, proof } = await encrypt(`Encrypting ${plural(payees.length, "amount")}`, vault.address, payees.map((p) => p.amount));
      const receipt = await send("Submit encrypted payroll", {
        address: vault.address, abi: vaultAbi, functionName: "submitBatch", args: [payees.map((p) => p.address), handles, proof],
      });
      for (const log of receipt.logs) {
        try {
          const event = decodeEventLog({ abi: vaultAbi, data: log.data, topics: log.topics });
          if (event.eventName !== "BatchSubmitted") continue;
          link(`/app/payroll/${event.args.batchId}`, "Open the payroll");
          return Number(event.args.batchId);
        } catch {
          // FHEVM and token events.
        }
      }
      return null;
    }, { vault: vault.address });
    if (id !== undefined && here.current) router.push(id === null ? "/app/payroll" : `/app/payroll/${id}`);
  };

  if (isPending) return <><PageHeader title="New payroll" /><Loading rows={5} /></>;
  if (isError && contributors.length === 0) {
    return <><PageHeader title="New payroll" /><Empty title="BNB testnet did not answer" action={<Button onClick={() => void refetch()}>Try again</Button>}>Your contributors could not be loaded.</Empty></>;
  }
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
  const people = active.map((c) => ({ address: c.address, name: nameOf(c.address) }));
  const paste = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const { amounts: read, unread } = readAmounts(String(new FormData(e.currentTarget).get("list") ?? ""), people);
    setAmounts((all) => ({ ...all, ...read }));
    setNote({
      text: `${plural(Object.keys(read).length, "amount")} filled in.${unread.length > 0 ? ` ${plural(unread.length, "line was", "lines were")} left out:` : ""}`,
      lines: unread.slice(0, 6).map((u) => `${u.line} (${u.why})`), bad: unread.length > 0,
    });
    setPasting(false);
  };

  return (
    <>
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
        <div className="min-w-0">
        <div className="mb-4 flex flex-wrap gap-3">
          <RepeatButton disabled={isBusy} onFill={(read, text) => { setAmounts(read); setNote({ text }); }} onProblem={(text) => setNote({ text, bad: true })} />
          <Button variant="secondary" disabled={isBusy} onClick={() => setPasting(true)}>Paste a list</Button>
        </div>
        {note && (
          <div role="status" className="mb-4 text-[0.9375rem]">
            <p className={note.bad && !note.lines ? "text-flame" : ""}>{note.text}</p>
            {note.lines && note.lines.length > 0 && <ul className="mt-1 list-disc pl-5 text-flame">{note.lines.map((l, i) => <li key={i} className="break-all">{l}</li>)}</ul>}
          </div>
        )}
        <ul className="rows" aria-label="Contributors">
          {active.map((c) => {
            const value = amounts[c.address] ?? "";
            const bad = value.trim() !== "" && parseMoney(value) === null;
            const name = nameOf(c.address);
            return (
              <li key={c.address} className="grid grid-cols-[minmax(0,1fr)_8.5rem] items-center gap-4 sm:grid-cols-[minmax(0,1fr)_12rem] sm:gap-5 border-b border-line py-3.5">
                <label htmlFor={`pay-${c.address}`} className="flex min-w-0 cursor-text items-center gap-4">
                  <AddressMark address={c.address} className="max-sm:hidden" />
                  <span className="min-w-0"><span className="block truncate font-semibold">{name ?? shortAddress(c.address)}</span>
                  {name && <span className="type-narrow text-sm text-ash">{shortAddress(c.address)}</span>}</span>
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
        </div>

        <aside className="panel self-start overflow-hidden p-6 lg:sticky lg:top-24" aria-label="Summary">
          <Light tone={!ready ? null : preview.passes === false ? "ember" : "volt"} className="opacity-40" />
          <dl className="relative grid gap-4">
            <div className="flex justify-between gap-4"><dt className="text-ash">People</dt><dd className="type-figure">{payees.length} of {MAX_BATCH_SIZE} at most</dd></div>
            <div><dt className="text-ash">Total</dt><dd className="type-figure mt-1 text-5xl font-semibold break-all">{formatMoney(total)}</dd></div>
          </dl>
          {total > 0n && preview.text && <p role="status" className={`relative mt-4 font-medium ${preview.passes ? "" : "text-flame"}`}>{preview.text}</p>}
          {tooMany && <p className="mt-4 text-sm text-flame">One payroll holds {MAX_BATCH_SIZE} people. Submit the rest in a second one.</p>}
          {!isSet(vault.treasury) && !preview.text && <p className="mt-4 text-sm text-ash">The treasury is empty, so this payroll will not be approved until the owner adds funds.</p>}
          <Button type="submit" disabled={!ready || isBusy} className="relative mt-7 min-h-14 w-full text-lg!">{encrypting ? "Working" : "Encrypt and submit"}</Button>
          <div className="relative mt-5 grid gap-2 text-sm text-mist">
            <p>Submitting does not pay anyone. The contract adds up the encrypted amounts and checks them against the limit. You confirm the payment next.</p>
            {vault.role !== "owner" && <p>The owner of this organization, {shortAddress(vault.owner)}, can read every amount you submit here.</p>}
            {!revealed && <p>You will sign once more to read the result.</p>}
          </div>
        </aside>
      </div>
    </form>
    <BudgetDialog open={showBudget} onClose={() => setShowBudget(false)} />
    <Dialog open={pasting} onClose={() => setPasting(false)} title="Paste a list">
      <form onSubmit={paste} className="grid gap-5">
        <Field id="amount-list" label="One payment per line" hint="A name or a wallet address, then the amount. Copying two columns from a spreadsheet works. The list stays in this browser tab.">
          <textarea id="amount-list" name="list" rows={8} className="field type-narrow py-3" placeholder={"Ada Lovelace, 1500.00"} spellCheck={false} autoComplete="off" aria-describedby="amount-list-note" />
        </Field>
        <Button type="submit" className="justify-self-start">Fill in the amounts</Button>
      </form>
    </Dialog>
    </>
  );
}

/** What the owner can already work out from their own figures. The contract decides, this only saves a failed try. */
function usePreview(total: bigint): { passes: boolean | null; text: string | null } {
  const vault = useVault();
  const limit = useFigure(vault.limit, vault.address);
  const spent = useFigure(vault.spent, vault.address);
  const treasury = useFigure(vault.treasury, vault.address);
  if (typeof limit.value !== "bigint" || typeof spent.value !== "bigint") return { passes: null, text: null };
  const left = limit.value - spent.value;
  const funds = typeof treasury.value === "bigint" ? treasury.value : isSet(vault.treasury) ? null : 0n;
  if (total > left) return { passes: false, text: `Over the limit by ${formatMoney(total - left)}. It would not be approved.` };
  if (funds !== null && total > funds) return { passes: false, text: `The treasury is short by ${formatMoney(total - funds)}. It would not be approved.` };
  return { passes: true, text: `Fits. ${formatMoney(left - total)} of the limit would be left.` };
}

/** Fills in the amounts of the last payroll this wallet can read, decrypted from the chain. Nothing was saved here. */
function RepeatButton({ disabled, onFill, onProblem }: { disabled: boolean; onFill: (amounts: Record<string, string>, text: string) => void; onProblem: (text: string) => void }) {
  const vault = useVault();
  const { account } = useWorkspace();
  const config = useConfig();
  const { batches } = useBatches(vault.address, vault.batchCount, 10);
  const { contributors } = useRoster(vault.address);
  const { covers, unlock, isUnlocking } = useFigures();
  const read = useReadAmounts();
  const [reading, setReading] = useState(false);
  const last = batches.find((b) => b.status !== "cancelled" && (vault.role === "owner" || b.manager === account));
  if (!last) return null;

  const fill = async () => {
    setReading(true);
    try {
      if (!covers(vault.address) && !(await unlock())) return;
      const payments = await readContract(config, { address: vault.address, abi: vaultAbi, chainId: CHAIN_ID, functionName: "getPayments", args: [BigInt(last.id)] });
      const values = await read(payments.map((p) => p.amount), vault.address);
      const active = new Set(contributors.filter((c) => c.active).map((c) => c.address));
      const kept = payments.flatMap((p, i) => (active.has(p.contributor) && values[i]! > 0n ? [[p.contributor, formatMoney(values[i]!)] as const] : []));
      const left = payments.length - kept.length;
      onFill(Object.fromEntries(kept), `Filled in from payroll ${last.id + 1}.${left > 0 ? ` ${plural(left, "person is", "people are")} no longer active and left out.` : ""} Check the amounts before you submit.`);
    } catch (e) {
      onProblem(explainError(e));
    } finally {
      setReading(false);
    }
  };
  return (
    <Button variant="secondary" disabled={disabled || reading || isUnlocking} onClick={() => void fill()}>
      {isUnlocking ? "Sign in your wallet" : reading ? "Decrypting" : `Repeat payroll ${last.id + 1}`}
    </Button>
  );
}
