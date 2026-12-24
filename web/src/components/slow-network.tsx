"use client";

import { useSlowNetwork } from "@/hooks/use-figures";
import { Notice } from "./ui/parts";

/** Says why a figure takes long, instead of leaving a seal that seems stuck. */
export function SlowNetwork() {
  if (!useSlowNetwork()) return null;
  return (
    <div role="status" className="mb-6 print:hidden">
      <Notice>Zama&apos;s test network is slow right now. Totals and results appear here as soon as it has computed them. Your transactions are safe on chain, and you can leave this page.</Notice>
    </div>
  );
}
