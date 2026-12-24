"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState, type ReactNode } from "react";
import { Art } from "../ui/art";
import { Digits } from "../ui/digits";
import { Seal } from "../ui/seal";
import { Unseal } from "../ui/unseal";
import { EXAMPLE, money } from "./example";

type Role = "Owner" | "Manager" | "Contributor" | "Public";
const ROLES: { id: Role; line: string }[] = [
  { id: "Owner", line: "Sets the limit, holds the treasury, and reads all of it." },
  { id: "Manager", line: "Reads only the payrolls they prepared themselves." },
  { id: "Contributor", line: "Reads their own payment, and nothing else." },
  { id: "Public", line: "Reads no amount at all." },
];
const total = EXAMPLE.reduce((sum, p) => sum + p.amount, 0);
const ROWS: { label: string; value: string; readers: Role[] }[] = [
  { label: "Treasury balance", value: money(48_000), readers: ["Owner"] },
  { label: "Spending limit", value: money(23_500), readers: ["Owner"] },
  { label: "Spent this cycle", value: money(0), readers: ["Owner"] },
  { label: "Payroll total", value: money(total), readers: ["Owner", "Manager"] },
  { label: "Fits the budget", value: "Yes", readers: ["Owner", "Manager"] },
  { label: `Payment to ${EXAMPLE[0]!.name}`, value: money(EXAMPLE[0]!.amount), readers: ["Owner", "Manager", "Contributor"] },
];

/** Switch the reader, and the same six values open or seal. The rules are the contract's own access grants. */
export function Access({ headline, wrap, children }: { headline: string; wrap: string; children: ReactNode }) {
  const [role, setRole] = useState<Role>("Owner");
  const step = (by: number) => {
    const next = ROLES[(ROLES.findIndex((r) => r.id === role) + by + ROLES.length) % ROLES.length]!.id;
    setRole(next);
    document.getElementById(`reader-${next}`)?.focus();
  };
  return (
    <div className={`${wrap} on-volt`}>
      <div className="flex items-end justify-between gap-6">
        <Unseal className={`${headline} max-w-[15ch]`}>Everyone reads what they need, and no more.</Unseal>
        <Art name="key" className="turn -mb-6 hidden w-64 shrink-0 md:block" sizes="256px" />
      </div>
      <div role="tablist" aria-label="Look as" className="mt-10 grid grid-cols-2 gap-1 rounded-[1.75rem] bg-ink p-1.5 text-paper sm:inline-grid sm:grid-cols-4">
        {ROLES.map((r) => (
          <button
            key={r.id} id={`reader-${r.id}`} type="button" role="tab" aria-selected={r.id === role} aria-controls="reader-panel" tabIndex={r.id === role ? 0 : -1}
            onClick={() => setRole(r.id)}
            onKeyDown={(e) => { const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (by) { e.preventDefault(); step(by); } }}
            className="relative min-h-12 rounded-full px-6 font-semibold transition-colors aria-selected:text-ink focus-visible:outline-volt!"
          >
            {r.id === role && <motion.span layoutId="reader" className="lit-volt absolute inset-0 rounded-full" transition={{ type: "spring", stiffness: 420, damping: 36 }} />}
            <span className="relative">{r.id}</span>
          </button>
        ))}
      </div>
      <div role="tabpanel" id="reader-panel" aria-labelledby={`reader-${role}`} tabIndex={0} className="mt-4 rounded-panel bg-white/75 px-5 py-3 shadow-[0_1px_2px_rgb(19_21_23/0.06),0_24px_60px_-24px_rgb(19_21_23/0.28)] sm:px-9 sm:py-5">
        <p className="py-3 text-lg font-medium">{ROLES.find((r) => r.id === role)!.line}</p>
        <dl>
          {ROWS.map((row, i) => {
            const open = row.readers.includes(role);
            return (
              <div key={row.label} className="flex min-h-16 items-center justify-between gap-6 border-t border-ink/12">
                <dt className="min-w-0 truncate font-medium">{row.label}</dt>
                <dd className="flex h-10 items-center text-2xl">
                  <AnimatePresence mode="popLayout" initial={false}>
                    {open
                      ? <motion.span key="open" className="type-figure font-semibold" exit={{ opacity: 0, transition: { duration: 0.14 } }}><Digits text={row.value} /></motion.span>
                      : <motion.span key="sealed" className="text-[#3f7fa3]" initial={{ opacity: 0, scaleY: 0.1 }} animate={{ opacity: 1, scaleY: 1 }} exit={{ opacity: 0, scaleY: 0.2, transition: { duration: 0.12 } }} transition={{ duration: 0.3, delay: i * 0.035 }}><Seal handle={EXAMPLE[i % 4]!.handle} bars={14} /><span className="sr-only">Encrypted, cannot read</span></motion.span>}
                  </AnimatePresence>
                </dd>
              </div>
            );
          })}
        </dl>
      </div>
      <p className="mt-4 font-medium">Example numbers.</p>
      {children}
    </div>
  );
}
