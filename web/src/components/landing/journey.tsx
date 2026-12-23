"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Light } from "../ui/light";
import { Seal } from "../ui/seal";
import { EXAMPLE, money } from "./example";

const STEPS = [
  { open: true, title: "Your wallet", text: "You type the amount. It exists as a number only here." },
  { open: false, title: "Your browser", text: "It encrypts the amount for one contract and one sender, and proves it did so correctly." },
  { open: false, title: "BNB Smart Chain", text: "The VEILPAY contract checks the proof, then orders the sum, the comparison and the payment." },
  { open: false, title: "Zama's FHE network", text: "It does that arithmetic on the encrypted values, without reading them." },
  { open: true, title: "The person paid", text: "They sign with their wallet. The access list lets them read their own payment, and no colleague's." },
];

/** One salary, followed by scrolling. The panel stays, and shows what each party can see. */
export function Journey() {
  const [active, setActive] = useState(0);
  const items = useRef<(HTMLLIElement | null)[]>([]);

  useEffect(() => {
    const seen = new IntersectionObserver((entries) => {
      for (const entry of entries) if (entry.isIntersecting) setActive(Number((entry.target as HTMLElement).dataset.step));
    }, { rootMargin: "-55% 0px -40% 0px" });
    items.current.forEach((item) => item && seen.observe(item));
    return () => seen.disconnect();
  }, []);

  const step = STEPS[active]!;
  return (
    <section id="how" className="mx-auto w-full max-w-[88rem] px-4 pt-24 sm:px-8 sm:pt-36">
      <h2 className="type-wide text-[clamp(2.25rem,5.2vw,4.75rem)]">Follow one salary.</h2>
      <p className="mt-6 max-w-2xl text-lg text-ash">Fully homomorphic encryption lets a computer do arithmetic on numbers it cannot read. Zama brings it to BNB Chain.</p>
      <div className="mt-12 grid gap-x-16 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="sticky top-4 z-10 h-[38vh] self-start lg:top-[12vh] lg:h-[76vh]">
          <div className="panel flex h-full flex-col justify-between overflow-hidden p-6 shadow-[0_24px_60px_-20px_rgb(0_0_0/0.8)] sm:p-10">
            <Light tone={step.open ? "volt" : "ice"} />
            <p className="type-title relative text-xl sm:text-2xl">{step.open ? "Readable here" : "Encrypted here"}</p>
            <div aria-live="off" className="relative flex h-[1.3em] items-center text-[clamp(2.75rem,8vw,7rem)]">
              <AnimatePresence mode="popLayout" initial={false}>
                {step.open
                  ? <motion.span key="open" className="type-wide tabular-nums" initial={{ opacity: 0, clipPath: "inset(0 100% 0 0)" }} animate={{ opacity: 1, clipPath: "inset(0 0% 0 0)" }} exit={{ opacity: 0, scaleX: 0.8 }} transition={{ duration: 0.5, ease: [0.2, 0.8, 0.2, 1] }}>{money(EXAMPLE[0]!.amount)}</motion.span>
                  : <motion.span key="sealed" className="text-ice" initial={{ opacity: 0, scaleY: 0.1 }} animate={{ opacity: 1, scaleY: 1 }} exit={{ opacity: 0, scaleY: 0.1 }} transition={{ type: "spring", stiffness: 210, damping: 21 }}><Seal handle={EXAMPLE[0]!.handle} bars={21} working={active === 3} /></motion.span>}
              </AnimatePresence>
            </div>
            <div aria-hidden="true" className="relative flex gap-2">
              {STEPS.map((s, i) => <span key={s.title} className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/15"><span className={`block h-full origin-left rounded-full bg-bone transition-transform duration-500 ${i <= active ? "" : "scale-x-0"}`} /></span>)}
            </div>
          </div>
        </div>
        <ol className="lg:pb-[20vh]">
          {STEPS.map((s, i) => (
            <li key={s.title} ref={(el) => { items.current[i] = el; }} data-step={i} className={`flex min-h-[34vh] flex-col justify-center transition-opacity duration-500 lg:min-h-[62vh] lg:first:min-h-[76vh] ${i === active ? "" : "lg:opacity-45"}`}>
              <h3 className="type-title text-[clamp(1.75rem,3vw,2.5rem)]">{s.title}</h3>
              <p className="mt-3 max-w-md text-lg text-ash">{s.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
