import { ViewTransition, type ReactNode } from "react";
import { Art, type ArtName } from "./art";
import { addressUrl } from "@/lib/config";
import { shortAddress } from "@/lib/format";
import { ExternalLink } from "./button";

export function PageHeader({ title, children, action, morph }: { title: string; children?: ReactNode; action?: ReactNode; /** Shared with the row this page was opened from. */ morph?: string }) {
  const heading = <h1 className={`type-title type-wide! text-[2.375rem] sm:text-[3.5rem] ${morph ? "w-fit" : "wipe"}`}>{title}</h1>;
  return (
    <header className="mb-10 scroll-mt-24 flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
      <div className="max-w-2xl">
        {morph ? <ViewTransition name={morph} share="morph" default="none">{heading}</ViewTransition> : heading}
        {children && <p className="mt-4 text-lg text-balance text-ash">{children}</p>}
      </div>
      {action}
    </header>
  );
}

export function Empty({ title, children, action, art }: { title: string; children: ReactNode; action?: ReactNode; art?: ArtName }) {
  return (
    <div className="panel flex flex-wrap-reverse items-center justify-between gap-x-10 gap-y-2 overflow-hidden px-6 py-8 sm:px-10">
      <div className="min-w-0 flex-1 basis-72">
        <p className="type-title text-2xl">{title}</p>
        <p className="mt-2 max-w-lg text-ash">{children}</p>
        {action && <div className="mt-6 flex flex-wrap gap-3">{action}</div>}
      </div>
      {art && <Art name={art} className="-my-3 w-44 sm:w-56" sizes="224px" />}
    </div>
  );
}

export function Notice({ tone = "ice", children, action }: { tone?: "ice" | "flame" | "volt"; children: ReactNode; action?: ReactNode }) {
  const edge = { ice: "border-ice/45", flame: "border-flame", volt: "border-spark" }[tone];
  return (
    <div className={`flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-[1.125rem] border bg-raised py-3.5 pr-4 pl-5 ${edge}`}>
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
    <div role="status" className="panel px-6 py-1 sm:px-7">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <span key={i} className="flex items-center justify-between gap-6 border-b border-line py-5.5 last:border-0">
          <span className="grid flex-1 gap-2.5"><span className="skeleton h-4" style={{ width: `${34 - (i % 3) * 6}%` }} /><span className="skeleton h-3" style={{ width: `${48 - (i % 2) * 10}%` }} /></span>
          <span className="skeleton h-5 w-20" />
        </span>
      ))}
    </div>
  );
}

/** The Overview before it is loaded: the same two panels at the same size, so nothing jumps when they fill. */
export function LoadingOverview() {
  return (
    <div role="status" className="grid gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
      <span className="sr-only">Loading from BNB testnet</span>
      <div className="panel flex min-h-[23rem] flex-col justify-between p-6 sm:min-h-[27rem] sm:p-10">
        <span className="skeleton h-6 w-28" />
        <span className="grid gap-5"><span className="skeleton h-16 w-3/5 sm:h-24" /><span className="skeleton h-5 w-20" /><span className="skeleton h-11 w-56 max-w-full rounded-full" /></span>
      </div>
      <div className="panel flex min-h-72 flex-col justify-between p-6 sm:p-8">
        <span className="grid gap-7"><span className="skeleton h-6 w-44" /><span className="skeleton h-14 rounded-2xl" /></span>
        <span className="grid gap-4"><span className="skeleton h-5" /><span className="skeleton h-5" /></span>
      </div>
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
