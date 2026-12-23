import type { ReactNode } from "react";
import { addressUrl } from "@/lib/config";
import { shortAddress } from "@/lib/format";
import { ExternalLink } from "./button";

export function PageHeader({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <header className="mb-10 flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
      <div className="max-w-2xl">
        <h1 className="type-title text-[2.125rem] sm:text-[2.75rem]">{title}</h1>
        {children && <p className="mt-3 text-ash">{children}</p>}
      </div>
      {action}
    </header>
  );
}

export function Empty({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="border-y border-line py-12">
      <p className="type-title text-xl">{title}</p>
      <p className="mt-2 max-w-lg text-ash">{children}</p>
      {action && <div className="mt-6 flex flex-wrap gap-3">{action}</div>}
    </div>
  );
}

export function Notice({ tone = "ice", children, action }: { tone?: "ice" | "flame" | "volt"; children: ReactNode; action?: ReactNode }) {
  const edge = { ice: "border-ice", flame: "border-flame", volt: "border-volt" }[tone];
  return (
    <div className={`flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-l-[3px] bg-raised py-3.5 pr-4 pl-5 ${edge}`}>
      <div className="max-w-2xl text-[0.9375rem]">{children}</div>
      {action}
    </div>
  );
}

export function AddressLink({ address, className = "" }: { address: string; className?: string }) {
  return <ExternalLink href={addressUrl(address)} className={`type-narrow ${className}`}>{shortAddress(address)}</ExternalLink>;
}

export function Loading({ rows = 3, label = "Loading from BNB testnet" }: { rows?: number; label?: string }) {
  return (
    <div role="status" className="grid gap-4 py-2">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <span key={i} className="skeleton block h-6" style={{ width: `${88 - i * 14}%` }} />
      ))}
    </div>
  );
}

export function Field({ id, label, hint, error, children }: { id: string; label: string; hint?: ReactNode; error?: string | null; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-[0.9375rem] font-semibold">{label}</label>
      {children}
      {error ? <p id={`${id}-note`} className="mt-2 text-sm text-flame">{error}</p> : hint && <p id={`${id}-note`} className="mt-2 text-sm text-ash">{hint}</p>}
    </div>
  );
}
