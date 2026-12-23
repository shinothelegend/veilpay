"use client";

import { motion } from "motion/react";

/** A large seal whose bars stand up when it comes into view. */
export function GrowingSeal({ handle, className = "" }: { handle: string; className?: string }) {
  const hex = handle.replace(/^0x/, "");
  return (
    <motion.svg viewBox="0 0 208 60" preserveAspectRatio="none" className={className} role="img" aria-label="Encrypted" initial="flat" whileInView="up" viewport={{ once: true, amount: 0.5 }} transition={{ staggerChildren: 0.025 }}>
      {Array.from({ length: 21 }, (_, i) => {
        const byte = parseInt(hex.slice(i * 2, i * 2 + 2), 16) || 0;
        const tall = 24 + (byte / 255) * 36;
        return <motion.rect key={i} x={i * 10} width={byte % 3 === 0 ? 7 : 4} y={(60 - tall) / 2} height={tall} fill="var(--color-graphite)" style={{ transformBox: "fill-box", transformOrigin: "center" }} variants={{ flat: { scaleY: 0.05 }, up: { scaleY: 1 } }} transition={{ type: "spring", stiffness: 170, damping: 17 }} />;
      })}
    </motion.svg>
  );
}
