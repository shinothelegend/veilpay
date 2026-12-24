"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { Art } from "../ui/art";
import { Seal } from "../ui/seal";
import { Unseal } from "../ui/unseal";
import { EXAMPLE, money } from "./example";

const LIMIT = 23_500;
const STEP = 250;

/** You are the manager. You learn whether it fits. You do not learn the limit. The whole section answers in light. */
export function GuardDemo() {
  const [amounts, setAmounts] = useState(EXAMPLE.map((p) => p.amount));
  const [asOwner, setAsOwner] = useState(false);
  const total = amounts.reduce((a, b) => a + b, 0);
  const fits = total <= LIMIT;
  const change = (i: number, by: number) => setAmounts((all) => all.map((a, j) => (j === i ? Math.max(0, a + by) : a)));

  return (
    <section id="guard" className="on-volt arrive relative overflow-hidden text-ink">
      <div aria-hidden="true" className="lit-volt absolute inset-0" />
      <div aria-hidden="true" className={`lit-ember absolute inset-0 transition-opacity duration-700 ${fits ? "opacity-0" : "opacity-100"}`} />
      <div aria-hidden="true" className="grain absolute inset-0" />
      <div className="relative mx-auto w-full max-w-[88rem] px-4 py-20 sm:px-8 sm:py-28">
        <div className="grid items-center gap-x-10 gap-y-4 lg:grid-cols-[minmax(0,1fr)_auto]">
          <div>
            <Unseal className="type-wide max-w-[13ch] text-[clamp(2.5rem,6.4vw,6rem)]">A budget that checks itself, blindfolded.</Unseal>
            <p className="mt-6 max-w-xl text-lg font-medium">The contract compares an encrypted payroll with an encrypted limit. Over the limit, it cannot pay.</p>
          </div>
          <Art name="dial" className="turn w-[min(24rem,58vw)] max-lg:ml-auto" sizes="(min-width: 1024px) 384px, 58vw" />
        </div>

        <div className="mt-8 grid overflow-hidden rounded-panel bg-graphite text-bone lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
          <ul className="p-5 sm:p-9">
            {EXAMPLE.map((p, i) => (
              <li key={p.address} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 border-b border-line py-3">
                <span className="truncate font-semibold">{p.name}</span>
                <span className="flex items-center gap-1">
                  <Step label={`Pay ${p.name} ${STEP} less`} onClick={() => change(i, -STEP)} path="M3 8h10" />
                  <span className="type-figure w-24 text-center text-lg font-semibold" aria-live="polite">{money(amounts[i]!)}</span>
                  <Step label={`Pay ${p.name} ${STEP} more`} onClick={() => change(i, STEP)} path="M3 8h10M8 3v10" />
                </span>
              </li>
            ))}
            <li className="flex items-center justify-between pt-6 text-xl font-bold"><span>Your total</span><span className="type-figure">{money(total)}</span></li>
          </ul>

          <div className="relative flex flex-col justify-between gap-10 overflow-hidden p-5 sm:p-9 max-lg:border-t max-lg:border-line">
            <span aria-hidden="true" className="light rounded-none!"><i data-tone="volt" data-on={fits} /><i data-tone="ember" data-on={!fits} /></span>
            <div className="relative flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
              <span className="font-medium">Spending limit</span>
              <span className="flex min-h-9 items-center text-2xl">
                {asOwner ? <span className="type-figure font-semibold">{money(LIMIT)}</span> : <Seal handle="0x91d47ab30fe85c26b91e7043da5f18c6e20b97f43a5d" bars={19} className="text-ice" />}
              </span>
            </div>
            <div aria-live="polite" className="relative min-h-[2em] text-[clamp(2.5rem,5.4vw,4.75rem)]">
              <AnimatePresence mode="wait" initial={false}>
                <motion.p key={String(fits)} className="type-wide" initial={{ clipPath: "inset(0 100% -10% 0)" }} animate={{ clipPath: "inset(0 0% -10% 0)" }} exit={{ opacity: 0 }} transition={{ duration: 0.32, ease: [0.2, 0.8, 0.2, 1] }}>
                  {fits ? "It fits the budget." : "It is over the limit."}
                </motion.p>
              </AnimatePresence>
            </div>
            <div className="relative flex flex-wrap items-center gap-x-6 gap-y-3">
              <button type="button" aria-pressed={asOwner} onClick={() => setAsOwner(!asOwner)} className="min-h-12 rounded-full bg-bone px-6 font-semibold text-graphite transition-transform active:scale-[0.97] focus-visible:outline-spark!">{asOwner ? "Back to the manager" : "Look as the owner"}</button>
              <p className="max-w-[15rem] font-medium">{asOwner ? "Only the owner reads the limit." : "This answer is all a manager gets."}</p>
            </div>
          </div>
        </div>
        <p className="mt-5 max-w-2xl font-medium">Example numbers. This demo runs in your browser without encryption. In the app, the contract runs the rule on encrypted values.</p>
      </div>
    </section>
  );
}

function Step({ label, onClick, path }: { label: string; onClick: () => void; path: string }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="grid size-11 place-items-center rounded-full bg-pressed transition-[background-color,color,transform] hover:bg-volt hover:text-ink active:scale-90 focus-visible:outline-spark!">
      <svg viewBox="0 0 16 16" className="size-4" stroke="currentColor" strokeWidth="2.25" aria-hidden="true"><path d={path} /></svg>
    </button>
  );
}
