"use client";

import { motion, stagger, type Variants } from "motion/react";
import { useState } from "react";

const line: Variants = { sealed: {}, open: { transition: { delayChildren: stagger(0.028) } }, gone: { transition: { delayChildren: stagger(0.012) } } };
const digit: Variants = {
  sealed: { opacity: 0, scaleX: 0.25, scaleY: 0.5 },
  open: { opacity: 1, scaleX: 1, scaleY: 1, transition: { type: "spring", stiffness: 420, damping: 26, opacity: { duration: 0.12 } } },
  gone: { opacity: 0, scaleX: 0.25, transition: { duration: 0.12 } },
};

const whole: Variants = { open: { opacity: 1 }, gone: { opacity: 0, scaleX: 0.9, transition: { duration: 0.14 } } };

/** The bars stand up as digits, left to right. No digit is ever shown that is not part of the real amount. */
export function Digits({ text }: { text: string }) {
  // Once it stands, the figure is ordinary text again, to select, copy and print.
  const [settled, setSettled] = useState<string | null>(null);
  return (
    <motion.span variants={line} initial="sealed" animate="open" exit="gone" onAnimationComplete={(state) => { if (state === "open") setSettled(text); }} className="inline-block whitespace-nowrap">
      {settled === text ? <motion.span variants={whole} className="inline-block">{text}</motion.span> : (
        <>
          <span className="sr-only">{text}</span>
          <span aria-hidden="true">{[...text].map((c, i) => <motion.span key={i} variants={digit} className="inline-block">{c}</motion.span>)}</span>
        </>
      )}
    </motion.span>
  );
}
