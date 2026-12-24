"use client";

import Link from "next/link";
import { ViewTransition } from "react";
import type { Address } from "viem";
import type { Batch } from "@/hooks/use-payroll";
import { formatTime, plural } from "@/lib/format";
import { Figure } from "../ui/figure";
import { BatchStatusLabel } from "./status";

export function BatchList({ vault, batches }: { vault: Address; batches: Batch[] }) {
  return (
    <ul className="rows">
      {batches.map((batch) => (
        <li key={batch.id} className="group relative grid min-h-18 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-1 border-b border-line py-4 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1.2fr)_minmax(0,1fr)_auto]">
          <span>
            {/* The link covers the whole row, next to the figure and not around it: a failed figure has its own button. */}
            <Link href={`/app/payroll/${batch.id}`} className="font-semibold transition-colors group-hover:text-spark after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:rounded-lg focus-visible:after:outline-2 focus-visible:after:outline-spark">
              <ViewTransition name={`payroll-${batch.id}`} share="morph" default="none"><span className="inline-block">Payroll {batch.id + 1}</span></ViewTransition>
            </Link>
            <span className="block text-sm text-ash">{formatTime(batch.submittedAt)}, {plural(batch.size, "person", "people")}</span>
          </span>
          <span className="text-right text-[0.9375rem] sm:text-left"><BatchStatusLabel vault={vault} batch={batch} /></span>
          <span className="col-span-2 text-lg sm:col-span-1 sm:text-right"><Figure handle={batch.total} contract={vault} /></span>
          <svg viewBox="0 0 16 16" className="size-4 text-edge transition-[translate,color] duration-200 group-hover:translate-x-1 group-hover:text-spark max-sm:hidden" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M6 3l5 5-5 5" /></svg>
        </li>
      ))}
    </ul>
  );
}
