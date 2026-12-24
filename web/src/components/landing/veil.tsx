"use client";

import { animate, motion, useMotionTemplate, useMotionValue, useTransform } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { useStill } from "@/hooks/use-still";
import { Seal } from "../ui/seal";
import { EXAMPLE, EXAMPLE_TOTAL, money } from "./example";

const total = EXAMPLE.reduce((sum, p) => sum + p.amount, 0);

/** One payroll, two readers. Drag the edge of the veil to move between them. */
export function Veil() {
  const still = useStill();
  const position = useMotionValue(100);
  const [value, setValue] = useState(50);
  const touched = useRef(false);
  const left = useMotionTemplate`${position}%`;
  const clip = useTransform(position, (p) => `inset(0 0 0 ${p}%)`);

  useEffect(() => {
    // Narrow screens need more room for the names.
    const rest = window.innerWidth < 640 ? 66 : 50;
    if (still) {
      position.set(rest);
      return;
    }
    const sweep = animate(position, rest, { delay: 0.5, duration: 1.5, ease: [0.3, 0, 0.1, 1] });
    return () => sweep.stop();
  }, [position, still]);

  const move = (next: number) => {
    if (!touched.current) {
      touched.current = true;
      position.stop();
    }
    setValue(next);
    position.set(next);
  };

  return (
    <figure>
      <div className="flex justify-between gap-6 pb-3 text-[0.9375rem] font-semibold">
        <span>What you see</span>
        <span className="text-ice">What BNB Chain sees</span>
      </div>
      <div className="relative touch-pan-y select-none">
        <Ledger open />
        <motion.div aria-hidden="true" className="absolute inset-0 bg-raised" style={{ clipPath: clip }}><Ledger open={false} /></motion.div>
        <motion.div aria-hidden="true" className="pointer-events-none absolute inset-y-0 w-1 -translate-x-1/2 bg-volt" style={{ left }}>
          <span className="absolute top-1/2 left-1/2 grid h-14 w-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-control bg-volt text-ink">
            <svg viewBox="0 0 20 16" className="w-5" fill="none" stroke="currentColor" strokeWidth="2.25"><path d="M6 3L1.500 8 6 13M14 3l4.500 5L14 13" /></svg>
          </span>
        </motion.div>
        <input
          type="range" min={0} max={100} value={value} onChange={(e) => move(Number(e.target.value))}
          aria-label="Move the veil between what you see and what the chain sees" aria-valuetext={`${value} percent of the ledger is readable`}
          className="veil-range absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
        />
        <span className="veil-focus pointer-events-none absolute -inset-1.5 rounded-control" />
      </div>
      <figcaption className="mt-3 text-sm text-ash">Example payroll. Drag the yellow edge.</figcaption>
    </figure>
  );
}

function Ledger({ open }: { open: boolean }) {
  return (
    <div className={`border-y-2 ${open ? "border-bone" : "border-ice"}`}>
      {EXAMPLE.map((p) => (
        <Row key={p.address} open={open} figure={money(p.amount)} label={open ? p.name : p.address} handle={p.handle} />
      ))}
      <Row open={open} figure={money(total)} label="Total" handle={EXAMPLE_TOTAL} isTotal />
    </div>
  );
}

/** The figure sits on the left and its seal on the right, so a veil halfway across shows both. */
function Row({ open, figure, label, handle, isTotal = false }: { open: boolean; figure: string; label: string; handle: string; isTotal?: boolean }) {
  return (
    <div className={`flex h-[4.25rem] items-center gap-4 px-4 sm:px-5 ${isTotal ? "h-20 font-semibold" : `border-b ${open ? "border-line" : "border-ice-dim"}`} ${open ? "" : "justify-end"}`}>
      {open ? (
        <>
          <span className={`type-figure shrink-0 text-xl sm:text-2xl ${isTotal ? "w-[6.75rem] font-bold sm:w-32" : "w-[5.75rem] sm:w-[6.75rem]"}`}>{figure}</span>
          <span className="truncate text-ash">{label}</span>
        </>
      ) : (
        <>
          <span className="type-narrow text-ash max-sm:hidden">{isTotal ? "" : label}</span>
          <Seal handle={handle} bars={isTotal ? 17 : 14} className="text-2xl text-ice sm:text-[1.75rem]" />
        </>
      )}
    </div>
  );
}
