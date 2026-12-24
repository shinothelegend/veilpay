"use client";

import { useEffect, useRef } from "react";

export type Tone = "ice" | "volt" | "ember";

/** The light inside a panel. It changes colour with the state: ice while sealed, warm once open, ember when refused. */
export function Light({ tone, className = "" }: { tone: Tone | null; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);

  // It leans a little towards a mouse over the panel. CSS moves it, this only says where the pointer is.
  useEffect(() => {
    const light = ref.current, panel = light?.parentElement;
    if (!light || !panel || !window.matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)").matches) return;
    const lean = (x: number, y: number) => { light.style.setProperty("--lean-x", x.toFixed(2)); light.style.setProperty("--lean-y", y.toFixed(2)); };
    const follow = (e: PointerEvent) => {
      const box = panel.getBoundingClientRect();
      lean(((e.clientX - box.left) / box.width) * 2 - 1, ((e.clientY - box.top) / box.height) * 2 - 1);
    };
    const rest = () => lean(0, 0);
    panel.addEventListener("pointermove", follow, { passive: true });
    panel.addEventListener("pointerleave", rest);
    return () => { panel.removeEventListener("pointermove", follow); panel.removeEventListener("pointerleave", rest); };
  }, []);

  return (
    <span ref={ref} aria-hidden="true" className={`light ${className}`}>
      {(["ice", "volt", "ember"] as const).map((t) => <i key={t} data-tone={t} data-on={t === tone} />)}
    </span>
  );
}
