"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ViewTransition, type ReactNode } from "react";
import { useAddressBook } from "@/hooks/use-payroll";
import { useWorkspace } from "@/hooks/use-workspace";
import { shortAddress } from "@/lib/format";
import { Ambient } from "./ambient";
import { AccountButton, WrongChain } from "./connect";
import { SlowNetwork } from "./slow-network";
import { OperationTray } from "./operation-tray";
import { RevealToggle } from "./reveal-toggle";
import { ThemeToggle } from "./theme";
import { Wordmark } from "./ui/seal";

const NAV = [
  { href: "/app", label: "Overview", short: "Overview", icon: "M2 3h6v7H2zM10 3h6v4h-6zM10 9h6v6h-6zM2 12h6v3H2z" },
  { href: "/app/payroll", label: "Payroll", short: "Payroll", icon: "M3 1h12v16l-3-2-3 2-3-2-3 2zM6 5h6v1.6H6zM6 9h6v1.6H6z" },
  { href: "/app/contributors", label: "Contributors", short: "People", icon: "M6.5 9a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM0 16c0-4 3-5.5 6.500-5.500S13 12 13 16zM12.500 9a3 3 0 100-6 5 5 0 010 6zM14.500 16H18c0-3-1.500-4.800-4-5.300 .8 1.300 1 3 .5 5.300z" },
  { href: "/app/privacy", label: "Privacy Center", short: "Privacy", icon: "M1 3h2.500v12H1zM5 6h2.500v9H5zM9 4h3v11H9zM13.500 8H17v7h-3.500z" },
  { href: "/app/activity", label: "Activity", short: "Activity", icon: "M1 10h3.500L7 3l4 12 2.500-5H17v-2h-4.700L11 10.500 7 -1 3.300 8H1z" },
  { href: "/app/settings", label: "Settings", short: "Settings", icon: "M1 4h8v2H1zM13 4h4v2h-4zM10 2.500h2v5h-2zM1 12h3v2H1zM8 12h9v2H8zM5 10.500h2v5H5z" },
];

export function useVaultName() {
  const { nameOf } = useAddressBook();
  return (vault: string) => nameOf(vault) ?? `Organization ${shortAddress(vault)}`;
}

export function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { vault, vaults, owned, select, employers, isLoading } = useWorkspace();
  const vaultName = useVaultName();
  const optionName = (v: `0x${string}`) => (owned.includes(v) ? vaultName(v) : `${vaultName(v)}, owned by someone else`);
  const isActive = (href: string) => (href === "/app" ? pathname === "/app" : pathname.startsWith(href));

  const active = NAV.findIndex((item) => isActive(item.href));

  return (
    <div className="relative isolate min-h-dvh lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)]">
      <Ambient />
      <a href="#main" className="sr-only z-50 bg-volt px-4 py-3 font-semibold text-ink focus:not-sr-only focus:fixed focus:top-3 focus:left-3">Skip to content</a>

      <aside className="sticky top-0 hidden h-dvh flex-col px-4 py-6 lg:flex">
        <Link href="/" className="inline-flex min-h-11 items-center px-3 text-lg"><Wordmark /></Link>
        {/* The place is kept while it loads, so the menu below never moves. */}
        <div className="mt-6 flex h-12 items-center">
          {vault ? <WorkspacePicker className="w-full" vaults={vaults} value={vault.address} onChange={select} nameOf={optionName} /> : isLoading && <span className="skeleton h-full w-full rounded-control" />}
        </div>
        <nav aria-label="Workspace" className="relative mt-6 grid gap-1">
          {/* Rows are 2.75rem high with a gap of 0.25rem, so the marker moves 3rem per row. */}
          {active !== -1 && <span aria-hidden="true" className="lit-volt absolute inset-x-0 top-0 h-11 rounded-full transition-transform duration-350 ease-firm" style={{ transform: `translateY(${active * 3}rem)` }} />}
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive(item.href) ? "page" : undefined}
              className="relative flex min-h-11 items-center gap-3.5 rounded-full px-4 font-medium text-ash transition-colors hover:text-bone aria-[current=page]:font-semibold aria-[current=page]:text-ink"
            >
              <svg viewBox="0 0 18 18" className="relative size-4.5" fill="currentColor" fillRule="evenodd" aria-hidden="true"><path d={item.icon} /></svg>
              <span className="relative">{item.label}</span>
            </Link>
          ))}
        </nav>
        <div className="mt-auto grid gap-3 px-3 text-[0.9375rem]">
          {employers.length > 0 && <Link href="/pay" className="inline-flex min-h-11 items-center underline decoration-edge underline-offset-4 hover:decoration-spark">Go to my pay</Link>}
          <p className="text-sm text-ash">BNB Smart Chain testnet. Test tokens only.</p>
        </div>
      </aside>

      <div className="min-w-0">
        <div className="sticky top-0 z-30 [view-transition-name:top-bar] flex items-center justify-between gap-3 top-bar px-4 pt-3 pb-5 sm:px-8 lg:px-10 lg:pt-6">
          <Link href="/" className="inline-flex min-h-11 items-center lg:hidden"><Wordmark /></Link>
          <span className="hidden lg:block" />
          <div className="flex items-center gap-2">
            <ThemeToggle className="max-sm:hidden" />
            <RevealToggle />
            <AccountButton />
          </div>
        </div>
        <main id="main" className="mx-auto max-w-7xl px-4 pt-4 pb-36 sm:px-8 lg:px-10 lg:pt-4 lg:pb-24">
          {vault && vaults.length > 1 && <WorkspacePicker className="mb-6 lg:hidden" vaults={vaults} value={vault.address} onChange={select} nameOf={optionName} />}
          <WrongChain /><SlowNetwork />
          {/* The key drops amounts and dialogs that belong to the organization that was open before. */}
          <ViewTransition key={pathname} enter="page" exit="page" default="none"><div key={vault?.address}>{children}</div></ViewTransition>
        </main>
      </div>

      <nav aria-label="Workspace" className="fixed inset-x-0 bottom-0 z-30 [view-transition-name:tab-bar] grid grid-cols-6 border-t border-line bg-graphite pb-[env(safe-area-inset-bottom)] lg:hidden">
        {active !== -1 && <span aria-hidden="true" className="absolute top-0 left-0 grid w-1/6 justify-center transition-transform duration-350 ease-firm" style={{ transform: `translateX(${active * 100}%)` }}><span className="lit-volt h-0.75 w-8 rounded-full" /></span>}
        {NAV.map((item) => (
          <Link key={item.href} href={item.href} aria-current={isActive(item.href) ? "page" : undefined} className="relative flex min-h-16 flex-col items-center justify-center gap-1.5 text-xs font-medium text-ash transition-colors aria-[current=page]:text-spark">
            <svg viewBox="0 0 18 18" className="size-4.5" fill="currentColor" fillRule="evenodd" aria-hidden="true"><path d={item.icon} /></svg>
            {item.short}
          </Link>
        ))}
      </nav>
      <OperationTray />
    </div>
  );
}

function WorkspacePicker({ vaults, value, onChange, nameOf, className = "" }: { vaults: readonly `0x${string}`[]; value: `0x${string}`; onChange: (v: `0x${string}`) => void; nameOf: (v: `0x${string}`) => string; className?: string }) {
  if (vaults.length < 2) return <p className={`truncate px-3 font-semibold ${className}`}>{nameOf(value)}</p>;
  return (
    <label className={`block ${className}`}>
      <span className="sr-only">Organization</span>
      <select value={value} onChange={(e) => onChange(e.target.value as `0x${string}`)} className="field truncate font-semibold">
        {vaults.map((v) => <option key={v} value={v}>{nameOf(v)}</option>)}
      </select>
    </label>
  );
}
