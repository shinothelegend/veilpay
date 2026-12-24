"use client";

import Link from "next/link";
import { useState, ViewTransition, type FormEvent } from "react";
import type { Address } from "viem";
import { useBalance, useReadContract } from "wagmi";
import { usePendingUnshield, useResumeUnshield, useUnshield } from "@zama-fhe/react-sdk";
import { UnshieldAlreadyFinalizedError } from "@zama-fhe/sdk";
import { useVaultName } from "@/components/shell";
import { Art } from "@/components/ui/art";
import { Button, ButtonLink, ExternalLink } from "@/components/ui/button";
import { CostChart } from "@/components/ui/cost-chart";
import { Dialog } from "@/components/ui/dialog";
import { Figure } from "@/components/ui/figure";
import { Light } from "@/components/ui/light";
import { AddressLink, Empty, Field, Loading, Notice } from "@/components/ui/parts";
import { useFigure, useFigureList, useFigures } from "@/hooks/use-figures";
import { useOperations } from "@/hooks/use-operations";
import { useBatchTransactions, usePayslips, type Batch, type Payment } from "@/hooks/use-payroll";
import { isSet, useWorkspace } from "@/hooks/use-workspace";
import { CHAIN_ID, CUSDC, cusdcAbi, FACTORY, FAUCET, INCOME_PROOF, txUrl, USDC } from "@/lib/config";
import { formatMoney, formatTime, parseMoney } from "@/lib/format";
import { saveFile, toCsv } from "@/lib/import";

export default function PayPage() {
  const { account } = useWorkspace();
  return account ? <MyPay key={account} account={account} /> : null;
}

function MyPay({ account }: { account: Address }) {
  const { employers, vaults, isLoading, error, refetch } = useWorkspace();
  const { data: balance, isError: balanceFailed, refetch: refetchBalance } = useReadContract({ address: CUSDC, abi: cusdcAbi, chainId: CHAIN_ID, functionName: "confidentialBalanceOf", args: [account], query: { refetchInterval: 15_000 } });
  const slips = usePayslips(employers, account);
  const { open, isUnlocking, unlock } = useFigures();
  const [unshielding, setUnshielding] = useState(false);
  const figure = useFigure(balance, CUSDC);
  const loading = isLoading || slips.isLoading;

  return (
    <>
      <section className="panel flex min-h-[26rem] flex-col justify-between overflow-hidden p-6 sm:min-h-[30rem] sm:p-10">
      <Light tone={figure.state === "open" ? "volt" : "ice"} />
      <Art name="payslip" priority className="absolute top-6 right-1 w-44 sm:top-4 sm:right-6 sm:w-72" sizes="288px" />
      <h1 className="type-title relative max-w-[9ch] sm:max-w-none text-xl sm:text-2xl">Your cUSDC balance</h1>
      <div className="relative">
      <p className="flex min-h-[1.2em] flex-wrap items-baseline gap-x-4 text-[clamp(2.75rem,10vw,7.5rem)] leading-none">{balance === undefined && balanceFailed ? <span className="type-title text-2xl sm:text-3xl">Your balance could not be loaded.</span> : <Figure handle={balance} contract={CUSDC} className="type-wide!" />}</p>
      <p className="mt-4 max-w-md text-mist">Encrypted on chain. Your employer can read what it paid you, but not this balance.</p>
      {isSet(balance) && (
        <div className="mt-6 flex flex-wrap gap-3">
          {!open && <Button disabled={isUnlocking} onClick={() => void unlock()}>{isUnlocking ? "Sign in your wallet" : "Show what I earned"}</Button>}
          <Button variant="bone" onClick={() => setUnshielding(true)}>Convert to USDC</Button>
        </div>
      )}
      </div>
      </section>
      <PendingUnshield />

      {slips.payslips.length > 1 && <Earnings payslips={slips.payslips} />}

      <section aria-labelledby="payslips" className="mt-16">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <h2 id="payslips" className="type-wide text-[2rem] sm:text-[2.75rem]">Payslips</h2>
          {INCOME_PROOF && <ButtonLink href="/pay/proofs" variant="secondary">Prove your income</ButtonLink>}
        </div>
        {!FACTORY ? <Notice tone="flame">No VEILPAY factory address is configured for this build, so payslips cannot be looked up.</Notice>
          : loading ? <Loading rows={4} />
          : (error || slips.error) && slips.payslips.length === 0 ? <Empty title="BNB testnet did not answer" action={<Button onClick={() => { refetch(); slips.refetch(); void refetchBalance(); }}>Try again</Button>}>Your payslips could not be loaded.</Empty>
          : slips.payslips.length === 0 ? (
            <Empty art="empty" title={employers.length > 0 ? "No payments yet" : "This wallet is not on a payroll"} action={vaults.length > 0 && <ButtonLink href="/app">Open my organization</ButtonLink>}>
              {employers.length > 0 ? "You are on a payroll. Your first payslip appears here as soon as you are paid." : "Give this address to your employer. Once they add you and pay you, your payslips appear here."}
            </Empty>
          ) : <ul className="rows">{slips.payslips.map((s) => <Payslip key={`${s.vault}-${s.batch.id}`} {...s} />)}</ul>}
      </section>
      <UnshieldDialog open={unshielding} onClose={() => setUnshielding(false)} account={account} balanceHandle={balance} />
    </>
  );
}

/** What this wallet earned, from its own payslips. The file is made here, from amounts that are already open. */
function Earnings({ payslips }: { payslips: ReturnType<typeof usePayslips>["payslips"] }) {
  const vaultName = useVaultName();
  const [saving, setSaving] = useState(false);
  const values = useFigureList(payslips.map((s) => ({ handle: s.payment.paid, contract: s.vault })));
  const amounts = values.map((v) => (typeof v === "bigint" ? v : null));
  const recent = payslips.slice(0, 12).map((s, i) => ({ id: `${s.vault}-${s.batch.id}`, name: vaultName(s.vault), when: formatTime(s.batch.closedAt), href: `/pay/${s.vault}/${s.batch.id}`, value: amounts[i]! })).reverse();
  const save = () => {
    const rows = payslips.map((s, i) => [vaultName(s.vault), s.vault, String(s.batch.id + 1), new Date(s.batch.closedAt * 1000).toISOString(), formatMoney(amounts[i]!).replaceAll(",", "")]);
    saveFile("payslips.csv", "text/csv;charset=utf-8", toCsv([["Employer", "Contract", "Payroll", "Paid at (UTC)", "Paid in cUSDC"], ...rows]));
    setSaving(false);
  };
  return (
    <section className="mt-4">
      <CostChart title="What you earned" total={`cUSDC in your last ${recent.length} payslips`} costs={recent} seal={payslips[0]!.payment.paid} />
      {amounts.every((a) => a !== null) && <Button variant="secondary" className="mt-4" onClick={() => setSaving(true)}>Save payslips as CSV</Button>}
      <Dialog open={saving} onClose={() => setSaving(false)} title="Save payslips as CSV">
        <p className="text-ash">The file holds everything you earned as plain text. Encryption does not protect it once it leaves this page.</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button onClick={save}>Save CSV file</Button>
          <Button variant="secondary" onClick={() => setSaving(false)}>Not now</Button>
        </div>
      </Dialog>
    </section>
  );
}

function Payslip({ vault, batch, payment }: { vault: Address; batch: Batch; payment: Payment }) {
  const vaultName = useVaultName();
  const { data } = useBatchTransactions(vault, batch);
  const figure = useFigure(payment.paid, vault);
  return (
    <li className="group relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-1 border-b border-line py-5">
      <div className="min-w-0">
        <Link href={`/pay/${vault}/${batch.id}`} className="block truncate font-semibold transition-colors group-hover:text-spark after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:rounded-lg focus-visible:after:outline-2 focus-visible:after:outline-spark">
          <ViewTransition name={`slip-${vault}-${batch.id}`} share="morph" default="none"><span className="inline-block">{vaultName(vault)}</span></ViewTransition>
        </Link>
        <p className="text-sm text-ash">{formatTime(batch.closedAt)}</p>
        <p className="relative z-10 mt-1 flex w-fit flex-wrap gap-x-5 text-sm">{data?.closed && <ExternalLink href={txUrl(data.closed)}>View transaction</ExternalLink>}<AddressLink address={vault} className="text-ash" /></p>
      </div>
      <div className="text-right text-2xl">
        <Figure handle={payment.paid} contract={vault} bars={16} className="font-semibold" />
      </div>
      {figure.state === "open" && figure.value === 0n && <p className="col-span-2 text-sm text-flame sm:text-right">Nothing was paid. This payroll did not pass its budget check.</p>}
    </li>
  );
}

/**
 * Anyone may send the last step of a conversion, so someone else can be first. Ours then reverts.
 * The SDK raises this error only after the chain says the USDC was delivered, so it is a success.
 */
function acceptFinished(error: unknown) {
  if (!(error instanceof UnshieldAlreadyFinalizedError)) throw error;
}

function PendingUnshield() {
  const { run, isBusy } = useOperations();
  const { data: hash } = usePendingUnshield(CUSDC);
  const { mutateAsync: resume } = useResumeUnshield(CUSDC);
  if (!hash || isBusy) return null;
  return (
    <div className="mt-8">
      <Notice tone="volt" action={<Button onClick={() => void run("Finish converting to USDC", async ({ report }) => {
        await resume({ unwrapTxHash: hash, onFinalizing: () => report("signing", "Fetching the decryption proof, then confirm in your wallet"), onFinalizeSubmitted: (tx) => report("confirming", "USDC released", { label: "Release USDC", hash: tx }) }).catch(acceptFinished);
      })}>Finish</Button>}>
        A conversion to USDC was started but not finished. Your funds are waiting.
      </Notice>
    </div>
  );
}

function UnshieldDialog({ open, onClose, account, balanceHandle }: { open: boolean; onClose: () => void; account: Address; balanceHandle: `0x${string}` | undefined }) {
  const { run, isBusy } = useOperations();
  const { mutateAsync: unshield } = useUnshield(CUSDC);
  const balance = useFigure(balanceHandle, CUSDC);
  const [value, setValue] = useState("");
  // People paid only in cUSDC often have no BNB, and both transactions need a fee.
  const gas = useBalance({ address: account, chainId: CHAIN_ID, query: { enabled: open, refetchInterval: open && 5_000 } });
  const noGas = gas.data?.value === 0n;
  const amount = parseMoney(value);
  const known = typeof balance.value === "bigint" ? balance.value : null;
  const error = value && !amount ? "Enter a positive amount with up to 6 decimals." : amount && known !== null && amount > known ? "This is more than you hold." : null;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!amount || error) return;
    onClose();
    setValue("");
    void run("Convert to USDC", async ({ report }) => {
      report("encrypting", "Encrypting the amount, then confirm in your wallet");
      await unshield({
        amount,
        onUnwrapSubmitted: (hash) => report("confirming", "Waiting for the public decryption", { label: "Burn cUSDC", hash }),
        onFinalizing: () => report("signing", "Fetching the decryption proof, then confirm in your wallet"),
        onFinalizeSubmitted: (hash) => report("confirming", "USDC released", { label: "Release USDC", hash }),
      }).catch(acceptFinished);
    });
  };

  return (
    <Dialog open={open} onClose={onClose} title="Convert to USDC">
      <form onSubmit={submit} className="grid gap-6">
        <Notice tone="flame">This makes the amount you convert public, linked to {`${account.slice(0, 6)}…${account.slice(-4)}`}. Converting your exact salary right after payday would reveal it.</Notice>
        <Field id="unshield" label="Amount" error={error} hint={known !== null ? `You hold ${formatMoney(known)} cUSDC.` : "Reveal your figures first to see your balance."}>
          <input id="unshield" className="field type-figure min-h-14 text-xl" inputMode="decimal" autoComplete="off" placeholder="0.00" value={value} onChange={(e) => setValue(e.target.value)} aria-invalid={Boolean(error)} aria-describedby="unshield-note" />
        </Field>
        <p className="text-sm text-ash">Two transactions, with a short wait for Zama&apos;s network in between. You receive <AddressLink address={USDC} /> test USDC, which has no real value.</p>
        {noGas && <Notice>This wallet has no test BNB, which pays the network fee. <ExternalLink href={FAUCET}>Get test BNB</ExternalLink></Notice>}
        <Button type="submit" disabled={!amount || Boolean(error) || isBusy || noGas} className="justify-self-start">Convert to USDC</Button>
      </form>
    </Dialog>
  );
}
