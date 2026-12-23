"use client";

import { AnimatePresence, motion } from "motion/react";
import { useId, useMemo, useState, type ReactNode } from "react";
import type { Address } from "viem";
import { useReadContracts } from "wagmi";
import { useFigure } from "@/hooks/use-figures";
import type { Batch, Payment } from "@/hooks/use-payroll";
import { isSet, useWorkspace, type Handle, type Vault } from "@/hooks/use-workspace";
import { ACL, aclAbi, CHAIN_ID, ZERO_HANDLE } from "@/lib/config";
import { formatMoney } from "@/lib/format";
import { Art } from "./ui/art";
import { Seal } from "./ui/seal";

type ViewId = "public" | "administrator" | "manager" | "contributor";

interface Line {
  label: string;
  handle: Handle;
  isVerdict?: boolean;
}

/**
 * The same ledger through different eyes. Whether a row is open or sealed is not decided here:
 * each cell is an answer from the FHEVM access control list on BNB testnet.
 */
export function Perspectives({ vault, batch, payments, nameOf }: { vault: Vault; batch: Batch | null; payments: readonly Payment[]; nameOf: (address: string) => string }) {
  const { account } = useWorkspace();
  const [view, setView] = useState<ViewId>("public");
  const [person, setPerson] = useState<Address | null>(null);
  const contributor = payments.find((p) => p.contributor === person)?.contributor ?? payments[0]?.contributor;
  const manager = batch && batch.manager !== vault.owner ? batch.manager : null;
  const tabs = useId();

  const views: { id: ViewId; label: string; address: Address | null; text: string }[] = [
    { id: "public", label: "Public observer", address: null, text: "Anyone with a block explorer. Each row asks the contract if the value was ever released to the public." },
    { id: "administrator", label: "Payroll administrator", address: vault.owner, text: "The owner of this organization. Sets the limit, funds the treasury, and can read all of it." },
    ...(manager ? [{ id: "manager" as const, label: "Payroll manager", address: manager, text: "Prepared this payroll. Reads its amounts and the guard's answer, but not the limit, the spending or the treasury." }] : []),
    ...(contributor ? [{ id: "contributor" as const, label: "Contributor", address: contributor, text: "One of the people paid. Reads their own payment once it is made, and nothing else." }] : []),
  ];
  const current = views.find((v) => v.id === view) ?? views[0]!;

  const lines = useMemo<Line[]>(() => {
    const shared: Line[] = [
      { label: "Treasury balance", handle: vault.treasury },
      { label: "Spending limit", handle: vault.limit },
      { label: "Spent this cycle", handle: vault.spent },
    ];
    if (!batch) return shared;
    return [
      ...shared,
      { label: `Payroll ${batch.id + 1}, approved`, handle: batch.verdict.approved, isVerdict: true },
      { label: `Payroll ${batch.id + 1}, total`, handle: batch.total },
      ...payments.map((p) => ({ label: `Payment to ${nameOf(p.contributor)}`, handle: batch.status === "executed" ? p.paid : p.amount })),
    ];
  }, [vault, batch, payments, nameOf]);

  const access = useReadContracts({
    allowFailure: false,
    contracts: lines.map((line) =>
      current.address
        ? ({ address: ACL, abi: aclAbi, chainId: CHAIN_ID, functionName: "persistAllowed", args: [line.handle, current.address] } as const)
        : ({ address: ACL, abi: aclAbi, chainId: CHAIN_ID, functionName: "isAllowedForDecryption", args: [line.handle] } as const),
    ),
    query: { staleTime: 15_000 },
  });
  const answers = access.data as readonly boolean[] | undefined;
  const checked = lines.filter((l) => l.handle !== ZERO_HANDLE).length;
  const readable = answers ? answers.filter((a, i) => a && lines[i]!.handle !== ZERO_HANDLE).length : null;

  return (
    <section aria-labelledby={`${tabs}-title`}>
      <h2 id={`${tabs}-title`} className="sr-only">Who can read what</h2>
      <div role="tablist" aria-label="Look through the eyes of" className="grid gap-1 rounded-[1.875rem] bg-raised p-1.5 sm:auto-cols-fr sm:grid-flow-col">
        {views.map((v) => (
          <button
            key={v.id} role="tab" type="button" id={`${tabs}-${v.id}`} aria-selected={v.id === current.id} aria-controls={`${tabs}-panel`} tabIndex={v.id === current.id ? 0 : -1}
            onClick={() => setView(v.id)}
            onKeyDown={(e) => {
              const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
              if (!step) return;
              e.preventDefault();
              const next = views[(views.indexOf(current) + step + views.length) % views.length]!;
              setView(next.id);
              document.getElementById(`${tabs}-${next.id}`)?.focus();
            }}
            className="relative min-h-12 rounded-full px-4 font-semibold text-ash transition-colors hover:text-bone aria-selected:text-graphite"
          >
            {v.id === current.id && <motion.span layoutId={`${tabs}-pill`} className="lit-volt absolute inset-0 rounded-full" transition={{ type: "spring", stiffness: 420, damping: 36 }} />}
            <span className="relative">{v.label}</span>
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`${tabs}-panel`} aria-labelledby={`${tabs}-${current.id}`} className="mt-8">
        <div className="flex items-center justify-between gap-6">
          <div className="min-w-0">
            <p className="type-wide text-[clamp(1.75rem,3.6vw,3rem)]" aria-live="polite">
              {readable === null ? (access.isError ? "The access list did not answer" : "Asking the access list") : checked === 0 ? "Nothing is encrypted here yet" : readable === 0 ? `Reads none of the ${checked} values` : `Reads ${readable} of the ${checked} values`}
            </p>
            <p className="mt-2 max-w-xl text-ash">{current.text}</p>
          {current.id === "contributor" && payments.length > 1 && (
            <label className="mt-5 grid max-w-xs gap-1.5 text-sm text-ash">
              Contributor
              <select className="field min-w-52 text-base text-bone" value={contributor} onChange={(e) => setPerson(e.target.value as Address)}>
                {payments.map((p) => <option key={p.contributor} value={p.contributor}>{nameOf(p.contributor)}</option>)}
              </select>
            </label>
          )}
          </div>
          <Art name="key" className="-my-4 w-32 shrink-0 max-sm:hidden lg:w-40" sizes="160px" />
        </div>
        <ul className="rows mt-6">
          {lines.map((line, i) => (
            <li key={line.label} className="grid min-h-15 grid-cols-[minmax(0,1fr)_minmax(0,auto)] items-center gap-6 border-b border-line py-3">
              <span className="min-w-0 truncate">{line.label}</span>
              <Cell line={line} vault={vault.address} allowed={answers?.[i]} mine={current.address !== null && current.address === account} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Cell({ line, vault, allowed, mine }: { line: Line; vault: Address; allowed: boolean | undefined; mine: boolean }) {
  // Only the connected wallet's own figures can be shown. For everyone else the row says what they could read.
  const figure = useFigure(line.handle, vault);
  let content: ReactNode;
  let key: string;
  if (!isSet(line.handle)) [key, content] = ["none", <span key="n" className="text-ash">Not set</span>];
  else if (allowed === undefined) [key, content] = ["wait", <span key="w" className="skeleton block h-5 w-28" />];
  else if (!allowed) [key, content] = ["sealed", <span key="s" className="flex items-center gap-3 text-ice"><span className="text-sm max-sm:sr-only">Sealed</span><Seal handle={line.handle} bars={16} className="text-xl" /></span>];
  else if (mine && figure.state === "open") [key, content] = ["value", <span key="v" className="type-figure text-lg font-semibold text-volt">{typeof figure.value === "bigint" ? formatMoney(figure.value) : figure.value ? "Yes" : "No"}</span>];
  else [key, content] = ["readable", <span key="r" className="rounded-full bg-volt px-3 py-1 text-sm font-bold text-graphite">Can read</span>];
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.span key={key} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.14 }} className="justify-self-end">{content}</motion.span>
    </AnimatePresence>
  );
}
