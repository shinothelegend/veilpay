import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

type Variant = "primary" | "secondary" | "quiet" | "danger" | "ink" | "glass" | "bone";

const base =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5.5 text-[0.9375rem] font-semibold leading-tight whitespace-nowrap active:scale-[0.97] disabled:active:scale-100";

const soft = "transition-[background-color,border-color,color,transform] duration-150";
const variants: Record<Variant, string> = {
  primary: "btn-lit text-ink disabled:text-ash",
  secondary: "border border-edge text-bone hover:border-bone hover:bg-raised disabled:border-line disabled:text-edge",
  quiet: "px-3! text-bone underline decoration-edge decoration-1 underline-offset-4 hover:decoration-spark disabled:text-edge disabled:no-underline",
  danger: "border border-flame/60 text-flame hover:border-flame hover:bg-flame/10 disabled:border-line disabled:text-edge",
  glass: "bg-graphite/72 text-bone hover:bg-graphite/85",
  bone: "bg-bone text-graphite hover:bg-bone/88 disabled:bg-pressed disabled:text-ash",
  ink: "bg-graphite text-bone hover:bg-pressed",
};

export function Button({ variant = "primary", className = "", ...props }: ComponentProps<"button"> & { variant?: Variant }) {
  return <button type="button" {...props} className={`${base} ${variant === "primary" ? "" : soft} ${variants[variant]} ${className}`} />;
}

export function ButtonLink({ variant = "primary", className = "", ...props }: ComponentProps<typeof Link> & { variant?: Variant; children: ReactNode }) {
  return <Link {...props} className={`${base} ${variant === "primary" ? "" : soft} ${variants[variant]} ${className}`} />;
}

export function ExternalLink({ href, children, className = "" }: { href: string; children: ReactNode; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className={`tap underline decoration-edge decoration-1 underline-offset-4 transition-colors hover:decoration-spark ${className}`}>
      {children}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}
