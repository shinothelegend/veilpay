"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ViewTransition, type ReactNode } from "react";
import { AccountButton, ConnectScreen, WrongChain } from "@/components/connect";
import { OperationTray } from "@/components/operation-tray";
import { RevealToggle } from "@/components/reveal-toggle";
import { Wordmark } from "@/components/ui/seal";
import { useWorkspace } from "@/hooks/use-workspace";

export default function PayLayout({ children }: { children: ReactNode }) {
  const { account } = useWorkspace();
  const pathname = usePathname();
  if (!account) return <ConnectScreen art="payslip" tone="ice" title="See what you earned.">Connect the wallet your employer pays. You read your own payslips here. Your colleagues cannot.</ConnectScreen>;
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 [view-transition-name:top-bar] flex items-center justify-between gap-3 bg-graphite/92 px-4 py-3 sm:px-10 print:hidden">
        <Link href="/" className="inline-flex min-h-11 items-center text-lg"><Wordmark /></Link>
        <div className="flex items-center gap-2"><RevealToggle /><AccountButton /></div>
      </header>
      <main className="mx-auto max-w-5xl px-4 pt-3 pb-36 sm:px-8 sm:pt-6 print:p-0">
        <WrongChain />
        <ViewTransition key={pathname} enter="page" exit="page" default="none"><div>{children}</div></ViewTransition>
      </main>
      <OperationTray />
    </div>
  );
}
