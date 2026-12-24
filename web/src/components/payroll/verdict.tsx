"use client";

import { useState } from "react";
import type { Address } from "viem";
import { useFigures, useSlowNetwork } from "@/hooks/use-figures";
import type { Batch } from "@/hooks/use-payroll";
import { Button } from "../ui/button";
import { Light } from "../ui/light";
import { Seal } from "../ui/seal";
import { useOutcome } from "./status";

/** Sealed and open are equally tall, so nothing below moves when the answer arrives. */
export const VERDICT_HEIGHT = "min-h-[25rem] sm:min-h-[23rem]";

/** The Budget Guard's answer. The contract computed it under encryption, and only this batch's manager and the owner can read it. */
export function Verdict({ vault, batch }: { vault: Address; batch: Batch }) {
  const { outcome, state, withinBudget, funded, retry } = useOutcome(vault, batch);
  const { unlock, isUnlocking } = useFigures();
  const slow = useSlowNetwork();
  // The light only floods in when the answer arrives in front of you, not on every visit to a payroll already read.
  const [arrives] = useState(state !== "open");

  if (outcome === "cancelled") {
    return (
      <section aria-labelledby="verdict" className="panel p-6 sm:p-10">
        <h2 id="verdict" className="type-title text-3xl">This payroll was cancelled.</h2>
        <p className="mt-2 max-w-xl text-ash">Nobody was paid, and it can no longer be paid.</p>
      </section>
    );
  }
  if (state !== "open" || outcome === "awaiting") {
    const copy = {
      sealed: ["The result is encrypted", "The contract compared this payroll with the limit without decrypting either. Sign once to read its answer."],
      unknown: ["Loading the result", "The contract's answer is still loading from BNB testnet."],
      opening: ["Reading the result", slow ? "Zama's network is still computing it. It appears here by itself once it is ready." : "Zama's network is computing and decrypting it for your wallet. This can take a few seconds."],
      open: ["Reading the result", "One moment."],
      denied: ["You cannot read this result", "Only the manager who submitted this payroll and the owner can."],
      failed: ["The result could not be read", "It may still be computing, or Zama's relayer did not answer. The app keeps trying."],
      empty: ["No result", "This payroll has not been checked."],
    }[state];
    return (
      <section aria-labelledby="verdict" className={`panel overflow-hidden p-6 sm:p-10 ${VERDICT_HEIGHT}`}>
        <Light tone={state === "denied" ? null : "ice"} />
        <Seal handle={batch.verdict.approved} bars={42} working={state === "opening" || state === "open"} className={`relative max-w-full overflow-hidden text-6xl sm:text-7xl ${state === "denied" ? "text-edge" : "text-ice"}`} />
        <h2 id="verdict" className="type-wide relative mt-7 text-[clamp(1.875rem,4vw,3.25rem)]">{copy[0]}</h2>
        <p className="relative mt-3 max-w-xl text-lg text-mist">{copy[1]}</p>
        {state === "sealed" && <Button className="relative mt-7 min-h-14 px-8 text-lg!" disabled={isUnlocking} onClick={() => void unlock()}>{isUnlocking ? "Sign in your wallet" : "Read the result"}</Button>}
        {state === "failed" && <Button className="relative mt-6" variant="secondary" onClick={retry}>Try again</Button>}
      </section>
    );
  }

  const good = outcome === "approved" || outcome === "paid";
  const [title, text] = {
    awaiting: ["", ""],
    approved: ["This payroll fits the budget.", "The guard runs once more at the moment of payment. If the limit or the treasury changed by then, nobody is paid."],
    "over-budget": ["This payroll is over the limit.", "Paying it would send zero to everyone. Lower the amounts in a new payroll, or ask the owner to raise the limit and check again."],
    unfunded: ["The treasury cannot cover this payroll.", "It fits the limit, but there is not enough cUSDC. Once the owner has added funds, check again."],
    paid: ["Everyone was paid.", "The amounts moved as encrypted cUSDC transfers. Each person can read their own."],
    executed: ["Payment sent.", ""],
    "nothing-paid": ["Nobody was paid.", withinBudget ? "At the moment of payment the treasury was too low, so every transfer was an encrypted zero. Nothing was spent." : "At the moment of payment this payroll was over the limit, so every transfer was an encrypted zero. Nothing was spent."],
  }[outcome] as [string, string];

  return (
    // The answer floods out from where the seal was, over the same cold panel, so the eye never loses its place.
    <section aria-labelledby="verdict" className={`panel grid overflow-hidden ${VERDICT_HEIGHT}`}>
    <Light tone="ice" />
    <div className={`grain relative flex flex-col p-6 sm:p-10 ${arrives ? "flood" : ""} ${good ? "on-volt lit-volt" : "lit-ember"}`}>
      <h2 id="verdict" className="type-wide text-[clamp(2.25rem,5.4vw,4.75rem)]">{title}</h2>
      <p className="mt-4 mb-7 max-w-xl text-lg font-medium">{text}</p>
      <dl className="mt-auto grid gap-x-10 gap-y-2 border-t border-current/25 pt-4 sm:grid-cols-2">
        <Check label="Within the spending limit" ok={withinBudget === true} />
        <Check label="Treasury can cover it" ok={funded === true} />
      </dl>
    </div>
    </section>
  );
}

function Check({ label, ok }: { label: string; ok: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4 sm:justify-start">
      <dt>{label}</dt>
      <dd className="flex items-center gap-2 font-bold">
        <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
          <path d={ok ? "M2.5 8.500l3.500 3.500L13.500 4" : "M3.500 3.500l9 9M12.500 3.500l-9 9"} />
        </svg>
        {ok ? "Yes" : "No"}
      </dd>
    </div>
  );
}
