"use client";

import { AnimatePresence, motion } from "motion/react";
import type { Address } from "viem";
import { useFigure, type Figure as FigureData } from "@/hooks/use-figures";
import type { Handle } from "@/hooks/use-workspace";
import { formatMoney } from "@/lib/format";
import { Digits } from "./digits";
import { Seal } from "./seal";

/** An encrypted amount: its seal, or the figure if this wallet may read it and asked to. */
export function Figure({ handle, contract, className = "", emptyLabel = "0.00", bars }: { handle: Handle | undefined; contract: Address; className?: string; emptyLabel?: string; bars?: number }) {
  const figure = useFigure(handle, contract);
  return <FigureView figure={figure} handle={handle ?? "0x"} className={className} emptyLabel={emptyLabel} bars={bars} />;
}

export function FigureView({ figure, handle, className = "", emptyLabel = "0.00", bars }: { figure: FigureData; handle: string; className?: string; emptyLabel?: string; bars?: number }) {
  if (figure.state === "unknown") return <span className={`inline-flex min-h-[1.2em] items-center ${className}`}><span className="skeleton h-[0.7em] w-[4.5em]" /><span className="sr-only">Not loaded yet</span></span>;
  if (figure.state === "empty") return <span className={`type-figure text-ash ${className}`}>{emptyLabel}</span>;
  if (figure.state === "failed") {
    return (
      <button type="button" onClick={figure.retry} className="tap relative z-10 text-left text-sm text-flame underline underline-offset-4">
        Could not be read. Try again
      </button>
    );
  }
  const isOpen = figure.state === "open" && typeof figure.value === "bigint";
  const label = { sealed: "Encrypted", denied: "Encrypted. Not readable by this wallet", opening: "Decrypting", open: "" }[figure.state];
  return (
    <span className={`type-figure relative inline-flex min-h-[1.2em] items-center ${className}`}>
      <AnimatePresence mode="popLayout" initial={false}>
        {isOpen ? (
          <Digits key="open" text={formatMoney(figure.value as bigint)} />
        ) : (
          <motion.span
            key="sealed" title={label} className={`inline-block ${figure.state === "denied" ? "text-edge" : "text-ice"}`}
            initial={{ opacity: 0, scaleY: 0.2 }} animate={{ opacity: 1, scaleY: 1 }} exit={{ opacity: 0, scaleY: 0.2, transition: { duration: 0.16 } }}
          >
            <Seal handle={handle} bars={bars} working={figure.state === "opening"} />
            <span className="sr-only">{label}</span>
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
}
