"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect } from "react";
import { useOperations, type Phase } from "@/hooks/use-operations";
import { txUrl } from "@/lib/config";
import { ExternalLink } from "./ui/button";
import { Seal } from "./ui/seal";

const HEADLINE: Record<Phase, string> = {
  preparing: "Preparing",
  encrypting: "Encrypting in your browser",
  signing: "Awaiting signature",
  executing: "Executing on BNB testnet",
  confirming: "Confirming",
  done: "Completed",
  failed: "Failed",
};

export function OperationTray() {
  const { current, dismiss, isBusy } = useOperations();
  const isDone = current?.phase === "done";
  // Success leaves by itself, and stays findable in Activity. A failure waits until it was read.
  useEffect(() => {
    if (!isDone) return;
    const timer = setTimeout(dismiss, 8_000);
    return () => clearTimeout(timer);
  }, [isDone, current?.id, dismiss]);
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-40 flex justify-end lg:inset-x-auto lg:right-6 lg:bottom-6">
      <AnimatePresence>
        {current && (
          <motion.section
            key={current.id}
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            aria-label={current.title}
            className="pointer-events-auto w-full rounded-3xl border border-line bg-raised p-5 shadow-[0_18px_40px_-12px_rgb(0_0_0/0.7)] sm:w-96"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className={`font-semibold ${current.phase === "failed" ? "text-flame" : current.phase === "encrypting" ? "text-ice" : ""}`}>{HEADLINE[current.phase]}</p>
                <p className="text-sm text-ash">{current.phase === "done" ? current.title : current.detail}</p>
              </div>
              {current.phase === "encrypting" && <Seal handle={`0x${"9c41e7b25f08d3a6".repeat(3)}`} bars={12} working className="mt-1 text-xl text-ice" />}
              {!isBusy && (
                <button type="button" onClick={dismiss} className="-mt-2.5 -mr-2.5 grid size-11 place-items-center text-ash hover:text-bone" aria-label="Dismiss">
                  <svg viewBox="0 0 16 16" className="size-4" stroke="currentColor" strokeWidth="1.75" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" /></svg>
                </button>
              )}
            </div>
            {current.error && <p className="mt-3 text-[0.9375rem]">{current.error}</p>}
            {current.phase === "encrypting" && <p className="mt-3 text-sm text-ash">The first time takes up to a minute, because your browser downloads the public encryption key.</p>}
            {current.transactions.length > 0 && (
              <ul className="mt-4 grid gap-1.5 border-t border-line pt-3 text-sm">
                {current.transactions.map((tx) => (
                  <li key={tx.hash} className="flex justify-between gap-4">
                    <span className={tx.confirmed ? "text-ash" : ""}>{tx.label}</span>
                    <ExternalLink href={txUrl(tx.hash)}>{tx.confirmed ? "Confirmed" : "Pending"}</ExternalLink>
                  </li>
                ))}
              </ul>
            )}
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
}
