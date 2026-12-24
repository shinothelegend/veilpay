"use client";

import { motion, useMotionValueEvent, useScroll, useSpring, useTransform, type MotionValue } from "motion/react";
import { useRef, useState } from "react";
import { useNarrow, useStill } from "@/hooks/use-still";
import { Seal } from "../ui/seal";
import { Unseal } from "../ui/unseal";
import { EXAMPLE, EXAMPLE_TOTAL, money } from "./example";

const STEPS = [
  { open: true, title: "Your wallet", text: "You type the amount. It exists as a number only here." },
  { open: false, title: "Your browser", text: "It encrypts the amount for one contract and one sender, and proves it did so correctly." },
  { open: false, title: "BNB Smart Chain", text: "The VEILPAY contract checks the proof, then orders the sum, the comparison and the payment." },
  { open: false, title: "Zama's FHE network", text: "It does that arithmetic on the encrypted values, without reading them." },
  { open: true, title: "The person paid", text: "They sign with their wallet. The access list lets them read their own payment, and no colleague's." },
];

/** Where in the scroll each part happens, from 0 to 1. The scene stands still between them, to be read. */
const SHUT = [0.06, 0.26] as const, JOIN = [0.34, 0.47] as const, ADD = [0.55, 0.67] as const, PART = [0.74, 0.81] as const, OPEN = [0.8, 0.98] as const;
const BOUNDS = [0, 0.16, 0.38, 0.58, 0.82, 1];
/** The four payments stand in rows. The first is the one we follow. A phone has the height to show them larger. */
const WIDE = { small: 0.47, rows: ["-0.84em", "-0.28em", "0.28em", "0.84em"] };
const TALL = { small: 0.9, rows: ["-1.8em", "-0.6em", "0.6em", "1.8em"] };

const [mine, ...others] = EXAMPLE as [(typeof EXAMPLE)[number], ...typeof EXAMPLE];
const amount = money(mine.amount);
/** When the edge of the glass, on its way from 0% to 130%, passes a point of the figure. */
const passes = ([from, to]: readonly [number, number], share: number) => from + (to - from) * ((13 + 66 * share) / 130);

/** One salary, followed by scrolling. Your hand seals it, adds it to the others, and opens it again. */
export function Journey() {
  const still = useStill();
  return (
    <section id="how" className="pt-24 sm:pt-36">
      <div className="mx-auto w-full max-w-[88rem] px-4 sm:px-8">
        <Unseal className="type-wide text-[clamp(2.25rem,5.2vw,4.75rem)]">Follow one salary.</Unseal>
        <p className="mt-6 max-w-2xl text-lg text-ash">Fully homomorphic encryption lets a computer do arithmetic on numbers it cannot read. Zama brings it to BNB Chain.</p>
      </div>
      {still ? <Steps /> : <Scene />}
    </section>
  );
}

function Scene() {
  const layout = useNarrow() ? TALL : WIDE;
  // Motion values are made once, so the other layout needs a new scene.
  return <Stagecraft key={layout.small} {...layout} />;
}

function Stagecraft({ small, rows }: typeof WIDE) {
  const track = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: track, offset: ["start start", "end end"] });
  const at = useSpring(scrollYProgress, { stiffness: 170, damping: 32, restDelta: 0.0004 });
  const [active, setActive] = useState(0);
  useMotionValueEvent(at, "change", (p) => setActive(Math.max(0, BOUNDS.findLastIndex((b, i) => i < STEPS.length && p >= b))));

  const ice = useTransform(at, [...SHUT], ["0%", "130%"]);
  const warm = useTransform(at, [...OPEN], ["0%", "130%"]);
  // The salary steps back into its row, joins the sum, and comes out again.
  const scale = useTransform(at, [JOIN[0], JOIN[0] + 0.09, ...PART], [1, small, small, 1]);
  const y = useTransform(at, [JOIN[0], JOIN[0] + 0.09, ...ADD], ["0em", rows[0]!, rows[0]!, "0em"]);
  const shown = useTransform(at, [ADD[1] - 0.03, ADD[1], PART[0], PART[0] + 0.03], [1, 0, 0, 1]);
  const sum = useTransform(at, [ADD[1] - 0.04, ADD[1], PART[0], PART[0] + 0.04], [0, 1, 1, 0]);
  const sumScale = useTransform(at, [ADD[1] - 0.04, ADD[1] + 0.04, ...PART], [small, 1, 1, small]);

  return (
    <div ref={track} className="relative mt-12 h-[440svh] sm:mt-16 sm:h-[520svh]">
      <div className="sticky top-3 mx-3 h-[calc(100svh-1.5rem)] overflow-hidden rounded-panel text-ink">
        <div aria-hidden="true" className="lit-volt absolute inset-0" />
        <motion.div aria-hidden="true" className="lit-ice veiled absolute inset-0" style={{ "--veil": ice } as object} />
        <motion.div aria-hidden="true" className="lit-volt veiled absolute inset-0" style={{ "--veil": warm } as object} />

        <div className="relative mx-auto flex h-full max-w-[88rem] flex-col justify-between p-6 sm:p-10">
          <div className="flex items-baseline justify-between gap-6">
            <p className="type-title text-xl sm:text-2xl">{STEPS[active]!.open ? "Readable here" : "Encrypted here"}</p>
            <p className="text-[0.9375rem] font-medium">Example salary</p>
          </div>

          <div aria-hidden="true" className="relative min-h-0 flex-1 text-[min(16.4vw,34svh,15rem)]">
            {others.map((p, i) => <Other key={p.address} at={at} handle={p.handle} index={i} small={small} row={rows[i + 1]!} />)}
            <motion.div className="absolute inset-0 flex origin-left items-center" style={{ opacity: sum, scale: sumScale }}><Seal handle={EXAMPLE_TOTAL} working={active === 3} className="text-[0.98em]" /></motion.div>
            <motion.div className="absolute inset-0 origin-left" style={{ scale, y, opacity: shown }}>
              <span className="type-wide type-figure absolute inset-0 flex items-center whitespace-nowrap">{[...amount].map((c, i) => <Digit key={i} at={at} share={i / amount.length}>{c}</Digit>)}</span>
              <span className="absolute inset-0 flex items-center gap-[0.088em]">{Array.from({ length: 21 }, (_, i) => <Bar key={i} at={at} index={i} />)}</span>
            </motion.div>
          </div>

          <div>
            <ol className="grid items-end">
              {STEPS.map((s, i) => (
                <li key={s.title} className={`[grid-area:1/1] transition-[opacity,transform] ease-firm ${i === active ? "duration-600" : `opacity-0 duration-250 ${i < active ? "-translate-y-8" : "translate-y-12"}`}`}>
                  <h3 className="type-wide text-[clamp(2rem,5.6vw,5rem)]">{s.title}</h3>
                  <p className="mt-3 min-h-[3.1em] max-w-xl text-lg font-medium sm:mt-4 sm:text-xl">{s.text}</p>
                </li>
              ))}
            </ol>
            <div aria-hidden="true" className="mt-5 flex gap-2 sm:mt-7">{STEPS.map((s, i) => <Part key={s.title} at={at} index={i} />)}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** One character of the amount. As the glass passes, it is pressed into a bar. */
function Digit({ at, share, children }: { at: MotionValue<number>; share: number; children: string }) {
  const shut = passes(SHUT, share), open = passes(OPEN, share);
  const scaleX = useTransform(at, [shut - 0.012, shut + 0.02, open - 0.012, open + 0.024], [1, 0.1, 0.1, 1]);
  const opacity = useTransform(at, [shut + 0.008, shut + 0.02, open - 0.012, open], [1, 0, 0, 1]);
  return <motion.span className="inline-block" style={{ scaleX, opacity }}>{children}</motion.span>;
}

function Bar({ at, index }: { at: MotionValue<number>; index: number }) {
  const byte = parseInt(mine.handle.slice(2 + index * 2, 4 + index * 2), 16);
  const shut = passes(SHUT, index / 21), open = passes(OPEN, index / 21);
  const scaleY = useTransform(at, [shut, shut + 0.034, open - 0.018, open + 0.01], [0, 1, 1, 0]);
  return <motion.span className="block shrink-0 bg-current" style={{ width: byte % 3 === 0 ? "0.2em" : "0.1em", height: `${(38 + (byte / 255) * 62) * 0.0092}em`, scaleY }} />;
}

/** A colleague's payment comes in from the right, and runs into the sum. */
function Other({ at, handle, index, small, row }: { at: MotionValue<number>; handle: string; index: number; small: number; row: string }) {
  const from = JOIN[0] + 0.03 + index * 0.022;
  const x = useTransform(at, [from, from + 0.075], ["100vw", "0vw"]);
  const y = useTransform(at, [...ADD], [row, "0em"]);
  const opacity = useTransform(at, [ADD[1] - 0.03, ADD[1]], [1, 0]);
  return <motion.div className="absolute inset-0 flex origin-left items-center" style={{ x, y, opacity, scale: small }}><Seal handle={handle} className="text-[0.98em]" /></motion.div>;
}

function Part({ at, index }: { at: MotionValue<number>; index: number }) {
  const scaleX = useTransform(at, [BOUNDS[index]!, BOUNDS[index + 1]!], [0, 1]);
  return <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink/18"><motion.span className="block h-full origin-left rounded-full bg-ink" style={{ scaleX }} /></span>;
}

/** The same five steps for people who asked for less motion: a plain list. */
function Steps() {
  return (
    <ol className="mx-auto mt-12 grid w-full max-w-[88rem] gap-3 px-4 sm:px-8">
      {STEPS.map((s) => (
        <li key={s.title} className={`grid items-center gap-x-10 gap-y-5 rounded-panel p-6 text-ink sm:grid-cols-2 sm:p-10 ${s.open ? "lit-volt" : "lit-ice"}`}>
          <div><h3 className="type-title text-3xl">{s.title}</h3><p className="mt-2 max-w-md text-lg font-medium">{s.text}</p></div>
          <p className="text-[clamp(2.75rem,8vw,6rem)] leading-none">{s.open ? <span className="type-wide type-figure">{amount}</span> : <><Seal handle={mine.handle} /><span className="sr-only">Encrypted</span></>}</p>
        </li>
      ))}
    </ol>
  );
}
