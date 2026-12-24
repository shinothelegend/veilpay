"use client";

import { motion, stagger, type Variants } from "motion/react";

const line: Variants = { sealed: {}, open: { transition: { delayChildren: stagger(0.06) } } };
const word: Variants = {
  sealed: { opacity: 0, scaleX: 0.16, y: "0.3em" },
  open: { opacity: 1, scaleX: 1, y: 0, transition: { type: "spring", stiffness: 190, damping: 24, opacity: { duration: 0.18 } } },
};

/** A headline that arrives as narrow bars and opens word by word, as a figure does when it is decrypted. */
export function Unseal({ children, className = "" }: { children: string; className?: string }) {
  return (
    <motion.h2 className={className} variants={line} initial="sealed" whileInView="open" viewport={{ once: true, amount: 0.45 }}>
      {children.split(" ").map((w, i) => [i > 0 && " ", <motion.span key={i} variants={word} className="inline-block origin-left">{w}</motion.span>])}
    </motion.h2>
  );
}
