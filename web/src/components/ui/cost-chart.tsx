"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { formatMoney } from "@/lib/format";
import { Digits } from "./digits";
import { Seal } from "./seal";

export interface Cost {
  id: string;
  /** What it is, and when it was. */
  name: string;
  when: string;
  href: string;
  /** Null while it is encrypted for this wallet. */
  value: bigint | null;
}

const day = (when: string) => when.split(",")[0]!.replace(/ \d{4}$/, "");

/**
 * One column per payment, oldest first. While amounts are sealed all columns are equally tall,
 * so the picture never hints at a figure. The list next to it holds the same numbers as text.
 */
export function CostChart({ title, total, costs, seal }: { title: string; total: string; costs: Cost[]; seal: string }) {
  const [at, setAt] = useState<string | null>(null);
  const picked = costs.find((c) => c.id === at) ?? null;
  const open = costs.every((c) => c.value !== null);
  const most = costs.reduce((max, c) => (c.value !== null && c.value > max ? c.value : max), 0n);
  const sum = costs.reduce((all, c) => all + (c.value ?? 0n), 0n);
  const first = day(costs[0]!.when), last = day(costs.at(-1)!.when);
  const shown = picked ? picked.value : open ? sum : null;

  return (
    <div className="panel grid gap-x-12 gap-y-8 p-6 sm:p-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)]">
      <div className="flex flex-col justify-between gap-5">
        <h2 className="type-title text-xl">{title}</h2>
        <div aria-live="polite">
          <p className="flex h-[1.2em] items-center text-[clamp(2rem,3.6vw,3rem)] leading-none">
            {shown !== null ? <span className="type-wide type-figure"><Digits key={picked?.id ?? "all"} text={formatMoney(shown)} /></span> : <><Seal handle={seal} bars={17} className="text-ice" /><span className="sr-only">Encrypted</span></>}
          </p>
          <p className="mt-2 text-[0.9375rem] text-ash">{picked ? `${picked.name}, ${picked.when}` : open ? total : "Encrypted. The columns are equal until you reveal them."}</p>
        </div>
      </div>
      <ol className="flex h-52 items-stretch gap-1 border-b border-edge sm:h-60 sm:gap-2" onPointerLeave={() => setAt(null)}>
        {costs.map((c, i) => {
          const share = c.value === null ? 0.5 : most > 0n ? Number((c.value * 1000n) / most) / 1000 : 0;
          return (
            <li key={c.id} className="min-w-0 max-w-36 flex-1">
              <Link
                href={c.href} onPointerEnter={() => setAt(c.id)} onFocus={() => setAt(c.id)} onBlur={() => setAt(null)}
                aria-label={`${c.name}, ${c.when}: ${c.value === null ? "encrypted" : `${formatMoney(c.value)} cUSDC`}`}
                className={`flex h-full flex-col justify-end transition-opacity duration-200 ${at && at !== c.id ? "opacity-45" : ""}`}
              >
                <motion.span
                  className={`block w-full min-h-0.5 rounded-t-[5px] transition-colors duration-500 ${c.value === null ? "bg-ice/55" : "bg-bar"}`}
                  initial={{ height: 0 }} animate={{ height: `${share * 100}%` }} transition={{ type: "spring", stiffness: 150, damping: 20, delay: i * 0.035 }}
                />
              </Link>
            </li>
          );
        })}
      </ol>
      <p aria-hidden="true" className="-mt-5 flex justify-between text-sm text-ash lg:col-start-2" style={{ maxWidth: `${costs.length * 9.4}rem` }}><span>{first}</span>{last !== first && <span>{last}</span>}</p>
    </div>
  );
}
