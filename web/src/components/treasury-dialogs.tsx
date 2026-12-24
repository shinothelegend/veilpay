"use client";

import { useState, type FormEvent } from "react";
import { useConfig, useReadContracts } from "wagmi";
import { readContract } from "wagmi/actions";
import { useOperations } from "@/hooks/use-operations";
import { isSet, useVault, useWorkspace } from "@/hooks/use-workspace";
import { useFigure } from "@/hooks/use-figures";
import { vaultAbi } from "@/lib/abi";
import { CHAIN_ID, CUSDC, cusdcAbi, USDC, usdcAbi } from "@/lib/config";
import { formatMoney, parseMoney } from "@/lib/format";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import { Field } from "./ui/parts";

interface DialogProps {
  open: boolean;
  onClose: () => void;
}

function AmountField({ id, label, value, onChange, hint }: { id: string; label: string; value: string; onChange: (v: string) => void; hint?: string }) {
  const invalid = value !== "" && parseMoney(value) === null;
  return (
    <Field id={id} label={label} hint={hint} error={invalid ? "Enter a positive amount with up to 6 decimals." : null}>
      <div className="relative">
        <input id={id} className="field type-figure min-h-14 pr-20 text-xl" inputMode="decimal" autoComplete="off" placeholder="0.00" value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={invalid} aria-describedby={`${id}-note`} />
        <span className="pointer-events-none absolute inset-y-0 right-4 grid place-items-center text-sm text-ash">cUSDC</span>
      </div>
    </Field>
  );
}

export function FundDialog({ open, onClose }: DialogProps) {
  const vault = useVault();
  const { account } = useWorkspace();
  const { run, isBusy } = useOperations();
  const config = useConfig();
  const [value, setValue] = useState("");
  const [source, setSource] = useState<"test" | "balance">("test");
  const amount = parseMoney(value);

  const { data } = useReadContracts({
    allowFailure: false,
    contracts: [
      { address: CUSDC, abi: cusdcAbi, chainId: CHAIN_ID, functionName: "confidentialBalanceOf", args: [account!] },
    ],
    query: { enabled: open && Boolean(account) },
  });
  const balanceHandle = data?.[0];
  const balance = useFigure(balanceHandle, CUSDC);
  const tooMuch = source === "balance" && amount !== null && typeof balance.value === "bigint" && amount > balance.value;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!amount || !account || !data || tooMuch) return;
    onClose();
    setValue("");
    void run("Add funds to the treasury", async ({ send, encrypt }) => {
      // Read now and not when the dialog opened: a permission may have run out since.
      const [usdc, allowance, isOperator] = await Promise.all([
        readContract(config, { address: USDC, abi: usdcAbi, chainId: CHAIN_ID, functionName: "balanceOf", args: [account] }),
        readContract(config, { address: USDC, abi: usdcAbi, chainId: CHAIN_ID, functionName: "allowance", args: [account, CUSDC] }),
        readContract(config, { address: CUSDC, abi: cusdcAbi, chainId: CHAIN_ID, functionName: "isOperator", args: [account, vault.address] }),
      ]);
      if (source === "test") {
        if (usdc < amount) await send("Mint test USDC", { address: USDC, abi: usdcAbi, functionName: "mint", args: [account, amount - usdc] });
        if (allowance < amount) await send("Approve USDC", { address: USDC, abi: usdcAbi, functionName: "approve", args: [CUSDC, amount] });
        await send("Shield USDC as cUSDC", { address: CUSDC, abi: cusdcAbi, functionName: "wrap", args: [account, amount] });
      }
      if (!isOperator) {
        // One hour is enough for this deposit. The vault can only ever pull from its own owner's call.
        const until = Math.floor(Date.now() / 1000) + 3600;
        await send("Allow this vault to pull, for one hour", { address: CUSDC, abi: cusdcAbi, functionName: "setOperator", args: [vault.address, until] });
      }
      const { handles, proof } = await encrypt("Encrypting the deposit", vault.address, [amount]);
      await send("Move encrypted funds to the treasury", { address: vault.address, abi: vaultAbi, functionName: "fundTreasury", args: [handles[0]!, proof] });
    }, { vault: vault.address });
  };

  return (
    <Dialog open={open} onClose={onClose} title="Add funds">
      <form onSubmit={submit} className="grid gap-6">
        <fieldset className="grid gap-2">
          <legend className="mb-2 font-semibold">Pay with</legend>
          {([
            ["test", "New test USDC", "Mints free test USDC and shields it. The amount you shield is public, so it hints at the size of your treasury."],
            ["balance", "My cUSDC balance", isSet(balanceHandle) ? (typeof balance.value === "bigint" ? `You hold ${formatMoney(balance.value)} cUSDC.` : "Already shielded, so no amount becomes public.") : balanceHandle === undefined ? "Looking up your balance." : "This wallet holds no cUSDC yet."],
          ] as const).map(([key, title, text]) => (
            <label key={key} className="flex cursor-pointer gap-4 rounded-control border border-line p-4 has-checked:border-spark has-disabled:cursor-not-allowed has-disabled:opacity-55">
              <input type="radio" name="source" className="mt-1 size-4 accent-volt" checked={source === key} onChange={() => setSource(key)} disabled={key === "balance" && !isSet(balanceHandle)} />
              <span><span className="block font-semibold">{title}</span><span className="mt-0.5 block text-sm text-ash">{text}</span></span>
            </label>
          ))}
        </fieldset>
        <AmountField id="fund-amount" label="Amount" value={value} onChange={setValue} hint={source === "test" ? "Up to five wallet confirmations the first time." : "One or two wallet confirmations."} />
        {tooMuch && <p className="text-sm text-flame">This is more cUSDC than you hold.</p>}
        {source === "balance" && typeof balance.value !== "bigint" && <p className="text-sm text-ash">Reveal your figures to see what you hold. If it is less than this amount, nothing moves.</p>}
        <Button type="submit" disabled={!amount || !data || isBusy || tooMuch} className="justify-self-start">Add funds</Button>
      </form>
    </Dialog>
  );
}

export function WithdrawDialog({ open, onClose }: DialogProps) {
  const vault = useVault();
  const { run, isBusy } = useOperations();
  const [value, setValue] = useState("");
  const amount = parseMoney(value);
  const treasury = useFigure(vault.treasury, vault.address);
  const tooMuch = amount !== null && typeof treasury.value === "bigint" && amount > treasury.value;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!amount || tooMuch) return;
    onClose();
    setValue("");
    void run("Withdraw from the treasury", async ({ send, encrypt }) => {
      const { handles, proof } = await encrypt("Encrypting the amount", vault.address, [amount]);
      await send("Withdraw encrypted funds", { address: vault.address, abi: vaultAbi, functionName: "withdrawTreasury", args: [handles[0]!, proof] });
    }, { vault: vault.address });
  };

  return (
    <Dialog open={open} onClose={onClose} title="Withdraw funds">
      <form onSubmit={submit} className="grid gap-6">
        <p className="text-ash">Moves cUSDC from the treasury to your wallet. The amount stays encrypted. If the treasury holds less than this, nothing moves.</p>
        <AmountField id="withdraw-amount" label="Amount" value={value} onChange={setValue} hint={typeof treasury.value === "bigint" ? `${formatMoney(treasury.value)} available.` : undefined} />
        {tooMuch && <p className="text-sm text-flame">The treasury holds less than this.</p>}
        <Button type="submit" disabled={!amount || isBusy || tooMuch} className="justify-self-start">Withdraw</Button>
      </form>
    </Dialog>
  );
}

export function BudgetDialog({ open, onClose }: DialogProps) {
  const vault = useVault();
  const { run, isBusy } = useOperations();
  const [value, setValue] = useState("");
  const [newCycle, setNewCycle] = useState(false);
  const amount = parseMoney(value);
  const isFirst = vault.cycle === 0;
  const spent = useFigure(vault.spent, vault.address);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!amount) return;
    onClose();
    setValue("");
    void run("Set the spending limit", async ({ send, encrypt }) => {
      const { handles, proof } = await encrypt("Encrypting your limit", vault.address, [amount]);
      await send("Save encrypted limit", { address: vault.address, abi: vaultAbi, functionName: "setBudget", args: [handles[0]!, proof, isFirst || newCycle] });
    }, { vault: vault.address });
  };

  return (
    <Dialog open={open} onClose={onClose} title={isFirst ? "Set a spending limit" : "Change the spending limit"}>
      <form onSubmit={submit} className="grid gap-6">
        <p className="text-ash">The most your organization can pay out in one budget cycle. The contract enforces it without seeing it. Payroll managers only learn whether a payroll fits.</p>
        <AmountField id="budget-amount" label="Limit per cycle" value={value} onChange={setValue} />
        {!isFirst && !newCycle && amount !== null && typeof spent.value === "bigint" && amount < spent.value && (
          <p className="text-sm text-flame">This cycle has already spent {formatMoney(spent.value)}. With this limit, no payroll passes until you start a new cycle.</p>
        )}
        {!isFirst && (
          <label className="flex cursor-pointer gap-4 rounded-control border border-line p-4 has-checked:border-spark">
            <input type="checkbox" className="mt-1 size-4 accent-volt" checked={newCycle} onChange={(e) => setNewCycle(e.target.checked)} />
            <span><span className="block font-semibold">Start a new cycle</span><span className="mt-0.5 block text-sm text-ash">Resets what counts as spent to zero, for example at the start of a month.</span></span>
          </label>
        )}
        <Button type="submit" disabled={!amount || isBusy} className="justify-self-start">Encrypt and save</Button>
      </form>
    </Dialog>
  );
}
