"use client";

import dynamic from "next/dynamic";
import type { ReactNode } from "react";
import { Light } from "./ui/light";
import { Wordmark } from "./ui/seal";

const Providers = dynamic(() => import("./providers"), {
  ssr: false,
  loading: () => (
    <div role="status" className="relative isolate grid min-h-dvh place-items-center overflow-hidden">
      <Light tone="ice" className="-z-10 opacity-75" />
      <span className="sr-only">Loading VEILPAY</span>
      <Wordmark className="waiting bg-transparent! text-xl" />
    </div>
  ),
});

export function ProductRoot({ children }: { children: ReactNode }) {
  return <Providers>{children}</Providers>;
}
