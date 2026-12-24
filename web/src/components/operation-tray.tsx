"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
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
const TONE: Partial<Record<Phase, string>> = { encrypting: "text-ice", failed: "text-flame" };

export function OperationTray() {
  const { current, dismiss, isBusy } = useOperations();
  const path = usePathname();
  const [held, setHeld] = useState(false);
  const isDone = current?.phase === "done";
  // Success leaves by itself, and stays findable in Activity. A failure waits until it was read.
  useEffect(() => {
    if (!isDone || held) return;
    const timer = setTimeout(dismiss, 8_000);
    return () => clearTimeout(timer);
  }, [isDone, held, current?.id, dismiss]);

  return (
    <div className="pointer-events-none fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-40 flex justify-end [view-transition-name:operation-tray] lg:inset-x-auto lg:right-6 lg:bottom-6">
      <AnimatePresence onExitComplete={() => setHeld(false)}>
        {current && (
          <motion.section
            key={current.id}
            initial={{ opacity: 0, y: 28, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98, transition: { duration: 0.18 } }}
            onPointerEnter={() => setHeld(true)}
            onPointerLeave={() => setHeld(false)}
            onFocus={() => setHeld(true)}
            onBlur={() => setHeld(false)}
            aria-label={current.title}
            className="pointer-events-auto relative w-full overflow-hidden rounded-3xl border border-line bg-raised p-5 shadow-[0_18px_40px_-12px_var(--color-shade)] sm:w-96"
          >
            <div className="relative flex items-start justify-between gap-4">
              <div className="flex min-w-0 items-start gap-3.5">
                <Mark phase={current.phase} />
                <div aria-live="polite" className="min-w-0">
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.p
                      key={current.phase} className={`font-semibold ${TONE[current.phase] ?? ""}`}
                      initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
                    >
                      {HEADLINE[current.phase]}
                    </motion.p>
                  </AnimatePresence>
                  <p className="text-sm text-ash">{isDone ? current.title : current.detail}</p>
                </div>
              </div>
              {!isBusy && (
                <button type="button" onClick={dismiss} className="-mt-2.5 -mr-2.5 grid size-11 shrink-0 place-items-center rounded-full text-ash transition-colors hover:text-bone" aria-label="Dismiss">
                  <svg viewBox="0 0 16 16" className="size-4" stroke="currentColor" strokeWidth="1.75" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" /></svg>
                </button>
              )}
            </div>
            {current.error && <p role="alert" className="mt-3 text-[0.9375rem]">{current.error}</p>}
            {current.phase === "encrypting" && <p className="mt-3 text-sm text-ash">The first time takes up to a minute, because your browser downloads the public encryption key.</p>}
            {current.transactions.length > 0 && (
              <ul className="mt-4 grid gap-1.5 border-t border-line pt-3 text-sm">
                {current.transactions.map((tx) => (
                  <motion.li key={tx.label} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} className="flex justify-between gap-4">
                    <span className={tx.confirmed ? "text-ash" : ""}>{tx.label}</span>
                    <ExternalLink href={txUrl(tx.hash)}>{tx.confirmed ? "Confirmed" : "Pending"}</ExternalLink>
                  </motion.li>
                ))}
              </ul>
            )}
            {isDone && current.link && current.link.href !== path && <Link href={current.link.href} onClick={dismiss} className="mt-3 inline-flex min-h-11 items-center font-semibold underline decoration-spark underline-offset-4">{current.link.label}</Link>}
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
}

/** One small sign per state: a working seal while encrypting, a turning arc while waiting, a tick or a cross at the end. */
function Mark({ phase }: { phase: Phase }) {
  const end = phase === "done" || phase === "failed";
  return (
    <span aria-hidden="true" className={`relative grid size-10 shrink-0 place-items-center overflow-hidden rounded-full ${phase === "done" ? "lit-volt" : phase === "failed" ? "lit-ember" : "bg-pressed"}`}>
      {phase === "encrypting" ? <Seal handle={`0x${"9c41e7b25f08d3a6".repeat(3)}`} bars={6} working className="text-xl text-ice" />
        : end ? (
          <svg viewBox="0 0 16 16" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round">
            <motion.path d={phase === "done" ? "M3 8.500l3.500 3.500L13 4.500" : "M4 4l8 8M12 4l-8 8"} initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.4, ease: [0.2, 0.8, 0.2, 1] }} />
          </svg>
        ) : <svg viewBox="0 0 20 20" className="size-6 animate-spin text-spark motion-reduce:animate-none" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M10 2.500a7.500 7.500 0 017.500 7.500" /></svg>}
    </span>
  );
}
