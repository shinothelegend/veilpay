"use client";

import dynamic from "next/dynamic";
import type { ReactNode } from "react";
import { Wordmark } from "./ui/seal";

const Providers = dynamic(() => import("./providers"), {
  ssr: false,
  loading: () => (
    <div role="status" className="grid min-h-dvh place-items-center">
      <span className="sr-only">Loading VEILPAY</span>
      <Wordmark className="skeleton bg-transparent! text-xl" />
    </div>
  ),
});

export function ProductRoot({ children }: { children: ReactNode }) {
  return <Providers>{children}</Providers>;
}
