"use client";

import { useEffect, useRef, useState } from "react";
import { useStill } from "@/hooks/use-still";
import { ButtonLink } from "../ui/button";
import { EXAMPLE, money } from "./example";
import { LENS, SCENE, VERTEX } from "./stage-shader";
import { Veil } from "./veil";

const REST = 52;

/** The hero. An example payroll runs behind fluted glass, and the glass turns every figure into a seal. */
export function Stage() {
  const still = useStill();
  const [paused, setPaused] = useState(false);
  const [value, setValue] = useState(REST);
  const [failed, setFailed] = useState(false);
  const root = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const band = useRef<HTMLDivElement>(null);
  const glassLink = useRef<HTMLSpanElement>(null);
  const live = useRef({ target: REST, moving: true, pressed: false });

  useEffect(() => {
    live.current.moving = !paused && !still;
  }, [paused, still]);

  useEffect(() => {
    if (!root.current || !canvas.current || !band.current || !glassLink.current) return;
    return start({ root: root.current, canvas: canvas.current, band: band.current, link: glassLink.current, live: live.current, still: Boolean(still), onFail: () => setFailed(true) });
  }, [still]);

  const move = (next: number) => {
    live.current.target = next;
    setValue(next);
  };

  return (
    <section ref={root} aria-labelledby="hero" className="relative isolate -mt-20 flex min-h-[max(100dvh,41rem)] flex-col overflow-hidden pt-20" style={{ "--split": `${REST}%` } as React.CSSProperties}>
      <canvas ref={canvas} aria-hidden="true" className={`absolute inset-0 -z-10 h-full w-full ${failed ? "hidden" : ""}`} />
      <div className="flex flex-1 flex-col items-center justify-center px-5 pt-6 pb-6 text-center">
        <div className="hero-leave">
        <h1 id="hero" className="type-wide text-[clamp(2.375rem,6.4vw,6.25rem)]">
          <span className="wipe block sm:inline-block">Your payroll. <span className="max-sm:block">Your numbers.</span></span>
          <span className="wipe block" style={{ "--delay": "160ms" } as React.CSSProperties}>Nobody else&apos;s.</span>
        </h1>
        <p className="rise mx-auto mt-6 max-w-[34rem] text-lg text-mist sm:text-xl" style={{ "--delay": "420ms" } as React.CSSProperties}>
          Confidential payroll on BNB Chain. Amounts stay encrypted, even while the contract checks them.
        </p>
        </div>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <ButtonLink href="/app#connect" className="min-h-14 px-8 text-lg!">Connect wallet</ButtonLink>
          <span ref={glassLink} className="inline-flex rounded-full p-1">
            <ButtonLink href="/pay#connect" variant="glass" className="min-h-12 px-7 text-lg!">See my pay</ButtonLink>
          </span>
        </div>
      </div>

      {failed ? <div className="mx-auto w-full max-w-3xl px-5 pb-12"><Veil /></div> : (
        <>
          <div ref={band} className="relative h-[clamp(9rem,27vh,17rem)] w-full touch-pan-y select-none">
            <p className="sr-only">Example: a payroll of {EXAMPLE.map((p) => `${money(p.amount)} for ${p.name}`).join(", ")}. Left of the glass the figures are readable. Right of it, they are encrypted.</p>
            <input
              type="range" min={6} max={94} value={value} onChange={(e) => move(Number(e.target.value))}
              onPointerDown={() => { live.current.pressed = true; }} onPointerUp={() => { live.current.pressed = false; }} onPointerCancel={() => { live.current.pressed = false; }}
              aria-label="Move the glass across the payroll" aria-valuetext={`${value} percent of the payroll is readable`}
              className="veil-range absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
            />
            <span aria-hidden="true" className="veil-handle pointer-events-none absolute top-1/2 grid h-24 w-12 -translate-1/2 place-items-center rounded-full text-ink" style={{ left: "var(--split)" }}>
              <svg viewBox="0 0 20 16" className="box-content w-5 rounded-full bg-paper px-1.5 py-2" fill="none" stroke="currentColor" strokeWidth="2.25"><path d="M6 3L1.500 8 6 13M14 3l4.500 5L14 13" /></svg>
            </span>
          </div>
          <div className="flex min-h-18 flex-wrap items-center justify-between gap-x-4 px-5 pb-4 font-semibold text-ink sm:px-10">
            <span>What you see</span>
            <span className="flex items-center justify-center gap-1.5 font-medium max-sm:order-first max-sm:basis-full">
              Example payroll
              {!still && (
                <button type="button" onClick={() => setPaused(!paused)} aria-label={paused ? "Play the animation" : "Pause the animation"} className="grid size-11 place-items-center rounded-full transition-colors hover:bg-ink/10 focus-visible:outline-ink!">
                  <svg viewBox="0 0 16 16" className="size-4" fill="currentColor" aria-hidden="true"><path d={paused ? "M4 2l10 6-10 6z" : "M3 2h3.500v12H3zM9.500 2H13v12H9.500z"} /></svg>
                </button>
              )}
            </span>
            <span className="text-right">What BNB Chain sees</span>
          </div>
        </>
      )}
    </section>
  );
}

const daylight = () => (document.documentElement.dataset.theme === "light" ? 1 : 0);

interface Parts {
  root: HTMLElement; canvas: HTMLCanvasElement; band: HTMLElement; link: HTMLElement;
  live: { target: number; moving: boolean; pressed: boolean }; still: boolean; onFail: () => void;
}

function start({ root, canvas, band, link, live, still, onFail }: Parts): () => void {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "low-power" });
  if (!gl) { onFail(); return () => {}; }
  const build = (fragment: string) => {
    const program = gl.createProgram()!;
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source); gl.compileShader(shader); gl.attachShader(program, shader);
    }
    gl.bindAttribLocation(program, 0, "at"); gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    const names = new Map<string, WebGLUniformLocation | null>();
    return { program, at: (name: string) => { if (!names.has(name)) names.set(name, gl.getUniformLocation(program, name)); return names.get(name)!; } };
  };
  const scene = build(SCENE), lens = build(LENS);
  if (!scene || !lens) { onFail(); return () => {}; }

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const texture = (wrap: number) => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [key, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, wrap], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, key, v);
    return t;
  };
  const tape = texture(gl.REPEAT), target = texture(gl.CLAMP_TO_EDGE), frame = gl.createFramebuffer();
  let aspect = 1;
  const paintTape = () => {
    const made = drawTape(getComputedStyle(document.body).fontFamily, Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE) as number, 8192));
    aspect = made.width / made.height;
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.bindTexture(gl.TEXTURE_2D, tape); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, made);
  };

  let width = 0, height = 0, ratio = 1, bandY = 0, bandH = 0, button = [0, 0, 0, 0];
  const measure = () => {
    const box = root.getBoundingClientRect(), b = band.getBoundingClientRect(), l = link.getBoundingClientRect();
    width = box.width; height = box.height; ratio = Math.min(window.devicePixelRatio || 1, 1.25);
    canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
    bandY = box.bottom - (b.top + b.height / 2); bandH = b.height;
    button = [l.left - box.left + l.width / 2, box.bottom - (l.top + l.height / 2), l.width / 2, l.height / 2];
    gl.bindTexture(gl.TEXTURE_2D, target);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, canvas.width, canvas.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target, 0);
  };

  let split = still ? live.target : 100, day = daylight(), clock = 4, scroll = 0, press = 0, last = 0, request = 0, visible = true;
  const draw = (now: number) => {
    request = 0;
    // Thirty frames a second look the same here, and halve the work for the graphics card.
    if (last && now - last < 30) { next(); return; }
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
    last = now;
    if (live.moving) { clock += dt; scroll += dt * Math.min(46, width * 0.05); }
    // Leaving the hero by scrolling draws the glass over the whole payroll.
    const away = still ? 0 : Math.min(1, Math.max(0, window.scrollY / (height * 0.62)));
    split += (live.target + (2 - live.target) * away - split) * (still ? 1 : 1 - Math.exp(-dt * (live.pressed ? 18 : 3.4 + away * 9)));
    day += (daylight() - day) * (still ? 1 : 1 - Math.exp(-dt * 7));
    press += ((live.pressed ? 1 : 0) - press) * (1 - Math.exp(-dt * 12));
    root.style.setProperty("--split", `${split.toFixed(3)}%`);
    const x = (split / 100) * width;

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.useProgram(scene.program); gl.bindTexture(gl.TEXTURE_2D, tape);
    gl.uniform2f(scene.at("size"), width, height); gl.uniform1f(scene.at("ratio"), ratio); gl.uniform1f(scene.at("clock"), clock); gl.uniform1f(scene.at("day"), day);
    gl.uniform1f(scene.at("split"), x); gl.uniform1f(scene.at("rib"), width < 640 ? 13 : 21);
    gl.uniform4f(scene.at("band"), bandY, bandH, bandH * aspect, scroll);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(lens.program); gl.bindTexture(gl.TEXTURE_2D, target);
    gl.uniform2f(lens.at("size"), width, height); gl.uniform1f(lens.at("ratio"), ratio); gl.uniform1f(lens.at("press"), press);
    gl.uniform4fv(lens.at("lens"), [x, bandY, 24 + press * 3, 48 + press * 3, ...button]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (visible && (!still || Math.abs(live.target - split) > 0.01)) next();
  };
  const next = () => { if (!request) request = requestAnimationFrame(draw); };

  const resize = new ResizeObserver(() => { measure(); next(); });
  const view = new IntersectionObserver(([entry]) => { visible = entry!.isIntersecting; last = 0; if (visible) next(); });
  // Without motion nothing repaints by itself, so a moved glass asks for a frame.
  const nudge = () => next();
  const lost = (e: Event) => { e.preventDefault(); cancelAnimationFrame(request); onFail(); };
  const theme = new MutationObserver(() => {
    // While the switch wipes across the page, the new picture must be finished from its first frame.
    if ("switching" in document.documentElement.dataset) day = daylight();
    next();
  });
  theme.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  band.addEventListener("input", nudge);
  canvas.addEventListener("webglcontextlost", lost);
  let stopped = false;
  void document.fonts.ready.then(() => { if (stopped) return; paintTape(); resize.observe(root); resize.observe(link); view.observe(root); });

  return () => {
    stopped = true;
    cancelAnimationFrame(request); resize.disconnect(); view.disconnect(); theme.disconnect();
    band.removeEventListener("input", nudge); canvas.removeEventListener("webglcontextlost", lost);
  };
}

/** The payroll as one endless strip: a name, and under it the amount. */
function drawTape(font: string, limit: number): HTMLCanvasElement {
  const strip = document.createElement("canvas"), ctx = strip.getContext("2d")!;
  let tall = 480;
  const lay = (paint: boolean) => {
    let x = 0;
    for (const p of EXAMPLE) {
      const amount = money(p.amount);
      ctx.fontStretch = "ultra-expanded"; ctx.letterSpacing = `${-tall * 0.026}px`; ctx.font = `680 ${tall * 0.74}px ${font}`;
      const wide = ctx.measureText(amount).width;
      if (paint) ctx.fillText(amount, x, tall * 0.93);
      ctx.fontStretch = "normal"; ctx.letterSpacing = "0px"; ctx.font = `600 ${Math.max(tall * 0.105, 1)}px ${font}`;
      if (paint) ctx.fillText(p.name, x + tall * 0.03, tall * 0.2);
      x += wide + tall * 0.42;
    }
    return x;
  };
  const wanted = lay(false);
  if (wanted > limit) tall = Math.floor((tall * limit) / wanted);
  strip.height = tall; strip.width = Math.floor(lay(false));
  ctx.fillStyle = "#000"; ctx.fillRect(0, 0, strip.width, strip.height); ctx.fillStyle = "#fff";
  lay(true);
  return strip;
}
