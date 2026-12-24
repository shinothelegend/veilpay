"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { decodeEventLog, encodeFunctionData, type Address } from "viem";
import { useConfig } from "wagmi";
import { readContracts } from "wagmi/actions";
import { useVaultName } from "@/components/shell";
import { Button, ButtonLink } from "@/components/ui/button";
import { Figure } from "@/components/ui/figure";
import { Light } from "@/components/ui/light";
import { Empty, Field, Loading, PageHeader } from "@/components/ui/parts";
import { useFigureList, useFigures } from "@/hooks/use-figures";
import { useIncomeProofs, type IncomeProof } from "@/hooks/use-income";
import { useOperations } from "@/hooks/use-operations";
import { usePayslips } from "@/hooks/use-payroll";
import { useWorkspace } from "@/hooks/use-workspace";
import { incomeAbi } from "@/lib/abi";
import { ACL, aclAbi, CHAIN_ID, INCOME_PROOF, MAX_BATCH_SIZE } from "@/lib/config";
import { BAD_ADDRESS, formatMoney, formatTime, parseAddress, parseMoney, plural, shortAddress } from "@/lib/format";

export default function ProofsPage() {
  const { account, employers, isLoading } = useWorkspace();
  const slips = usePayslips(employers, account);
  const proofs = useIncomeProofs(account);
  if (!INCOME_PROOF) return <Empty title="Not available" art="empty" action={<ButtonLink href="/pay">My payslips</ButtonLink>}>This build has no income proof contract.</Empty>;
  return (
    <>
      <PageHeader title="Prove your income">Show a landlord or a bank that you earn enough. They get a yes or a no, and never your salary.</PageHeader>
      {isLoading || slips.isLoading ? <Loading rows={5} />
        : slips.payslips.length > 0 ? <ProofForm key={account} payslips={slips.payslips} />
        : slips.error ? <Empty title="BNB testnet did not answer" action={<Button onClick={slips.refetch}>Try again</Button>}>Your payslips could not be loaded.</Empty>
        : <Empty title="No payslips yet" art="empty">A proof counts what you were paid through VEILPAY.</Empty>}
      <ProofList title="Made for you" proofs={proofs.received} who={(p) => p.contributor} />
      <ProofList title="Made by you" proofs={proofs.made} who={(p) => p.verifier} prefix="For " />
    </>
  );
}

type Payslips = ReturnType<typeof usePayslips>["payslips"];

function ProofForm({ payslips }: { payslips: Payslips }) {
  const router = useRouter();
  const config = useConfig();
  const vaultName = useVaultName();
  const { run, isBusy } = useOperations();
  const { open, unlock, isUnlocking, want } = useFigures();
  // One signature then also opens the proof that is about to be made.
  useEffect(() => want(INCOME_PROOF!), [want]);
  const vaults = [...new Set(payslips.map((s) => s.vault))];
  const [vault, setVault] = useState<Address>(vaults[0]!);
  const listed = payslips.filter((s) => s.vault === vault).slice(0, 24);
  const [left, setLeft] = useState<ReadonlySet<string> | null>(null);
  const key = (s: Payslips[number]) => `${s.vault}-${s.batch.id}`;
  // The last three are chosen to begin with: what a landlord usually asks for.
  const isChosen = (s: Payslips[number], i: number) => (left ? left.has(key(s)) : i < 3);
  const chosen = listed.filter(isChosen);
  const [amount, setAmount] = useState("");
  const [address, setAddress] = useState("");

  const minimum = parseMoney(amount);
  const verifier = parseAddress(address);
  const own = verifier !== null && payslips[0]!.payment.contributor === verifier;
  const values = useFigureList(chosen.map((s) => ({ handle: s.payment.paid, contract: s.vault })));
  const total = chosen.length > 0 && values.every((v) => typeof v === "bigint") ? (values as bigint[]).reduce((a, b) => a + b, 0n) : null;
  const tooMany = chosen.length > MAX_BATCH_SIZE;
  const ready = minimum !== null && verifier !== null && !own && chosen.length > 0 && !tooMany;

  const toggle = (s: Payslips[number]) => {
    const next = new Set(chosen.map(key));
    if (!next.delete(key(s))) next.add(key(s));
    setLeft(next);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ready || !INCOME_PROOF) return;
    const to = INCOME_PROOF;
    const id = await run("Prove income", async ({ encrypt, send, link }) => {
      const handles = chosen.map((s) => s.payment.paid);
      const allowed = await readContracts(config, { allowFailure: false, contracts: handles.map((handle) => ({ address: ACL, abi: aclAbi, chainId: CHAIN_ID, functionName: "persistAllowed", args: [handle, to] }) as const) });
      const missing = handles.filter((_, i) => !allowed[i]);
      if (missing.length > 0) {
        await send(`Let the proof count ${plural(missing.length, "payslip")}`, {
          address: ACL, abi: aclAbi, functionName: "multicall", args: [missing.map((handle) => encodeFunctionData({ abi: aclAbi, functionName: "allow", args: [handle, to] }))],
        });
      }
      const { handles: [floor], proof } = await encrypt("Encrypting the amount", to, [minimum]);
      const ids = chosen.map((s) => BigInt(s.batch.id)).sort((a, b) => (a < b ? -1 : 1));
      const receipt = await send("Make the proof", { address: to, abi: incomeAbi, functionName: "prove", args: [vault, ids, floor!, proof, verifier] });
      for (const log of receipt.logs) {
        if (log.address.toLowerCase() !== to.toLowerCase()) continue;
        const event = decodeEventLog({ abi: incomeAbi, data: log.data, topics: log.topics });
        link(`/pay/proofs/${event.args.id}`, "Open the proof");
        return Number(event.args.id);
      }
      return null;
    }, { vault });
    if (typeof id === "number") router.push(`/pay/proofs/${id}`);
  };

  return (
    <form onSubmit={submit} className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="panel grid gap-7 p-6 sm:p-8">
        {vaults.length > 1 && (
          <Field id="employer" label="Employer">
            <select id="employer" className="field" value={vault} onChange={(e) => { setVault(e.target.value as Address); setLeft(null); }}>
              {vaults.map((v) => <option key={v} value={v}>{vaultName(v)}</option>)}
            </select>
          </Field>
        )}
        <fieldset>
          <legend className="mb-1 text-[0.9375rem] font-semibold">Payslips to count</legend>
          <ul>
            {listed.map((s, i) => (
              <li key={key(s)} className="border-b border-line last:border-0">
                <label className="flex min-h-14 cursor-pointer items-center gap-4 py-2">
                  <input type="checkbox" className="size-5 accent-spark" checked={isChosen(s, i)} onChange={() => toggle(s)} />
                  <span className="min-w-0 flex-1">{formatTime(s.batch.closedAt)}</span>
                  <Figure handle={s.payment.paid} contract={s.vault} bars={14} className="font-semibold" />
                </label>
              </li>
            ))}
          </ul>
          {tooMany && <p className="mt-2 text-sm text-flame">A proof can count {MAX_BATCH_SIZE} payslips at most.</p>}
        </fieldset>
        <Field id="minimum" label="Paid at least, in total" error={amount && minimum === null ? "Enter a positive amount with up to 6 decimals." : null} hint="In cUSDC. It is encrypted too, because it would hint at your salary.">
          <input id="minimum" className="field type-figure min-h-14 text-xl" inputMode="decimal" autoComplete="off" placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} aria-describedby="minimum-note" />
        </Field>
        <Field id="verifier" label="Who may read the answer" error={address && !verifier ? BAD_ADDRESS : own ? "Enter the other person's wallet address, not your own." : null} hint="The wallet address of your landlord or bank. Nobody else can read it.">
          <input id="verifier" className="field" autoComplete="off" spellCheck={false} placeholder="0x" value={address} onChange={(e) => setAddress(e.target.value)} aria-describedby="verifier-note" />
        </Field>
      </div>
      <aside aria-label="Summary" className="panel overflow-hidden p-6 sm:p-8 lg:sticky lg:top-24">
        <Light tone={total !== null ? "volt" : "ice"} />
        <div className="relative">
          <p className="text-ash">They will read</p>
          <p role="status" className="type-title mt-2 text-2xl">
            {!minimum ? "Enter an amount" : total === null ? `Yes or no: paid at least ${formatMoney(minimum)}` : total >= minimum ? `Yes, paid at least ${formatMoney(minimum)}` : `No, not paid ${formatMoney(minimum)}`}
          </p>
          <p className="mt-3 text-sm text-ash">{total !== null ? `Your total is ${formatMoney(total)}. Only you see this.` : `From ${plural(chosen.length, "payslip")}.`}</p>
          {!open && <Button variant="secondary" className="mt-4" disabled={isUnlocking} onClick={() => void unlock()}>{isUnlocking ? "Sign in your wallet" : "Show my payslips"}</Button>}
          <Button type="submit" className="mt-6 w-full" disabled={!ready || isBusy}>Make the proof</Button>
          <p className="mt-4 text-sm text-ash">Public: that you made a proof, for whom, and which payrolls it counts. Not public: the amount and the answer. It cannot be taken back.</p>
        </div>
      </aside>
    </form>
  );
}

function ProofList({ title, proofs, who, prefix = "" }: { title: string; proofs: IncomeProof[]; who: (p: IncomeProof) => Address; prefix?: string }) {
  const vaultName = useVaultName();
  if (proofs.length === 0) return null;
  return (
    <section className="mt-14">
      <h2 className="type-title mb-4 text-2xl">{title}</h2>
      <ul className="rows">
        {proofs.map((p) => (
          <li key={p.id} className="group relative flex items-center justify-between gap-5 border-b border-line py-4">
            <div className="min-w-0">
              <Link href={`/pay/proofs/${p.id}`} className="font-semibold transition-colors group-hover:text-spark after:absolute after:inset-0">{prefix}{shortAddress(who(p))}</Link>
              <p className="text-sm text-ash">{formatTime(p.createdAt)}, {plural(p.payrolls, "payroll")} of {vaultName(p.vault)}</p>
            </div>
            <Figure handle={p.minimum} contract={INCOME_PROOF!} bars={16} className="font-semibold" />
          </li>
        ))}
      </ul>
    </section>
  );
}
