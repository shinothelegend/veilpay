"use client";

import Link from "next/link";
import type { Address } from "viem";
import type { Batch } from "@/hooks/use-payroll";
import { formatTime, plural } from "@/lib/format";
import { Figure } from "../ui/figure";
import { BatchStatusLabel } from "./status";

export function BatchList({ vault, batches }: { vault: Address; batches: Batch[] }) {
  return (
    <ul className="rows">
      {batches.map((batch) => (
        <li key={batch.id} className="border-b border-line">
          <Link href={`/app/payroll/${batch.id}`} className="grid min-h-18 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-1 py-4 transition-colors hover:text-volt sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1.2fr)_minmax(0,1fr)]">
            <span>
              <span className="block font-semibold">Payroll {batch.id + 1}</span>
              <span className="text-sm text-ash">{formatTime(batch.submittedAt)}, {plural(batch.size, "person", "people")}</span>
            </span>
            <span className="text-right text-[0.9375rem] sm:text-left"><BatchStatusLabel vault={vault} batch={batch} /></span>
            <span className="col-span-2 text-lg sm:col-span-1 sm:text-right"><Figure handle={batch.total} contract={vault} /></span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
