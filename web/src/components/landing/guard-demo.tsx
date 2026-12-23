"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { Seal } from "../ui/seal";
import { EXAMPLE, money } from "./example";

const LIMIT = 21_500;
const STEP = 250;

/** You are the manager. You learn whether it fits. You do not learn the limit. */
export function GuardDemo() {
  const [amounts, setAmounts] = useState(EXAMPLE.map((p) => p.amount));
  const [asOwner, setAsOwner] = useState(false);
  const total = amounts.reduce((a, b) => a + b, 0);
  const fits = total <= LIMIT;
  const change = (i: number, by: number) => setAmounts((all) => all.map((a, j) => (j === i ? Math.max(0, a + by) : a)));

  return (
    <div className="grid gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-stretch">
      <ul className="border-t-2 border-graphite">
        {EXAMPLE.map((p, i) => (
          <li key={p.address} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 border-b border-graphite/25 py-2.5">
            <span className="truncate font-semibold">{p.name}</span>
            <span className="flex items-center gap-1.5">
              <Step label={`Pay ${p.name} ${STEP} less`} onClick={() => change(i, -STEP)} path="M3 8h10" />
              <span className="type-figure w-24 text-center text-lg font-semibold" aria-live="polite">{money(amounts[i]!)}</span>
              <Step label={`Pay ${p.name} ${STEP} more`} onClick={() => change(i, STEP)} path="M3 8h10M8 3v10" />
            </span>
          </li>
        ))}
        <li className="flex items-center justify-between pt-5 text-xl font-bold"><span>Your total</span><span className="type-figure">{money(total)}</span></li>
      </ul>

      <div className="flex flex-col justify-between gap-8 bg-graphite p-6 text-bone sm:p-9">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <span className="text-ash">Spending limit</span>
          <span className="flex min-h-9 items-center text-2xl">
            {asOwner ? <span className="type-figure font-semibold">{money(LIMIT)}</span> : <Seal handle="0x91d47ab30fe85c26b91e7043da5f18c6e20b97f43a5d" bars={19} className="text-ice" />}
          </span>
        </div>
        <div aria-live="polite" className="min-h-[2em] text-[clamp(2.25rem,5vw,4rem)]">
          <AnimatePresence mode="wait" initial={false}>
            <motion.p
              key={String(fits)} className={`type-wide ${fits ? "text-volt" : "text-flame"}`}
              initial={{ clipPath: "inset(0 100% 0 0)" }} animate={{ clipPath: "inset(0 0% 0 0)" }} exit={{ opacity: 0 }} transition={{ duration: 0.32, ease: [0.2, 0.8, 0.2, 1] }}
            >
              {fits ? "It fits the budget." : "It is over the limit."}
            </motion.p>
          </AnimatePresence>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-5 border-t border-line pt-5">
          <p className="max-w-xs text-sm text-ash">{asOwner ? "Only the owner can read this figure." : "This answer is all a manager gets."}</p>
          <button type="button" aria-pressed={asOwner} onClick={() => setAsOwner(!asOwner)} className="min-h-11 rounded-control border border-edge px-4 font-semibold hover:border-bone focus-visible:outline-volt!">{asOwner ? "Back to the manager" : "Look as the owner"}</button>
        </div>
      </div>
    </div>
  );
}

function Step({ label, onClick, path }: { label: string; onClick: () => void; path: string }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="grid size-11 place-items-center rounded-control border-2 border-graphite transition-colors hover:bg-graphite hover:text-volt">
      <svg viewBox="0 0 16 16" className="size-4" stroke="currentColor" strokeWidth="2.25" aria-hidden="true"><path d={path} /></svg>
    </button>
  );
}
