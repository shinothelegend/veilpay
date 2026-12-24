"use client";

import { useEffect, useId, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { PAGE_COLOR, THEME_KEY, type Choice, type Theme } from "@/lib/theme";

const listeners = new Set<() => void>();
const lightSystem = () => window.matchMedia("(prefers-color-scheme: light)");

function readChoice(): Choice {
  try {
    const saved = window.localStorage.getItem(THEME_KEY);
    return saved === "light" || saved === "dark" ? saved : "system";
  } catch {
    return "system";
  }
}
const resolve = (choice: Choice): Theme => (choice === "system" ? (lightSystem().matches ? "light" : "dark") : choice);
const shown = (): Theme => (document.documentElement.dataset.theme === "light" ? "light" : "dark");

function paint(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => meta.setAttribute("content", PAGE_COLOR[theme]));
}

/** Draws the other theme across the window through fluted glass. Without view transitions, or with reduced motion, it just switches. */
function show(theme: Theme) {
  const root = document.documentElement;
  const apply = () => { paint(theme); flushSync(() => listeners.forEach((listener) => listener())); };
  if (theme === shown() || !document.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return apply();
  root.dataset.switching = "";
  const change = document.startViewTransition(apply);
  void change.finished.finally(() => delete root.dataset.switching);
}

function choose(choice: Choice) {
  try {
    if (choice === "system") window.localStorage.removeItem(THEME_KEY);
    else window.localStorage.setItem(THEME_KEY, choice);
  } catch {
    // Storage can be blocked. The choice then lasts until the page is closed.
  }
  show(resolve(choice));
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
export const useTheme = () => useSyncExternalStore(subscribe, shown, () => "dark" as Theme);
const useChoice = () => useSyncExternalStore(subscribe, readChoice, () => "system" as Choice);

/** Follows the system while nothing is chosen, and other tabs when something is. */
export function ThemeSync() {
  useEffect(() => {
    paint(shown());
    const follow = () => show(resolve(readChoice()));
    const system = lightSystem();
    const other = (e: StorageEvent) => { if (e.key === THEME_KEY || e.key === null) follow(); };
    system.addEventListener("change", follow);
    window.addEventListener("storage", other);
    return () => { system.removeEventListener("change", follow); window.removeEventListener("storage", other); };
  }, []);
  return null;
}

const RAYS = [0, 45, 90, 135, 180, 225, 270, 315];

export function ThemeToggle({ className = "" }: { className?: string }) {
  const theme = useTheme();
  const moon = useId();
  const next = theme === "dark" ? "light" : "dark";
  return (
    <button type="button" onClick={() => choose(next)} aria-label={`Switch to ${next} mode`} title={`Switch to ${next} mode`} className={`group grid size-11 shrink-0 place-items-center rounded-full text-bone transition-[background-color,scale] hover:bg-bone/10 active:scale-90 ${className}`}>
      {/* The moon's shadow slides off, and the rays stand up. */}
      <svg viewBox="0 0 20 20" className="size-5 transition-transform duration-500 ease-firm group-hover:rotate-20" aria-hidden="true">
        <mask id={moon}><rect width="20" height="20" fill="#fff" /><circle cx="13.5" cy="7" r="5.2" fill="#000" className="transition-transform duration-500 ease-firm in-data-[theme=light]:translate-x-3 in-data-[theme=light]:-translate-y-3" /></mask>
        <circle cx="10" cy="10" r="7" fill="currentColor" mask={`url(#${moon})`} className="origin-center transition-transform duration-500 ease-firm in-data-[theme=light]:scale-[0.58]" />
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
          {RAYS.map((r) => <path key={r} d="M10 1v1.800" transform={`rotate(${r} 10 10)`} className="opacity-0 transition-opacity duration-300 in-data-[theme=light]:opacity-100 in-data-[theme=light]:delay-150" />)}
        </g>
      </svg>
    </button>
  );
}

const CHOICES: { id: Choice; label: string }[] = [{ id: "system", label: "System" }, { id: "light", label: "Light" }, { id: "dark", label: "Dark" }];

export function ThemePicker({ name }: { name: string }) {
  const choice = useChoice();
  const at = CHOICES.findIndex((c) => c.id === choice);
  return (
    <fieldset className="relative grid max-w-sm grid-cols-3 rounded-full bg-pressed p-1">
      <legend className="sr-only">Appearance</legend>
      <span aria-hidden="true" className="lit-volt absolute inset-y-1 left-1 w-[calc((100%-0.5rem)/3)] rounded-full transition-transform duration-350 ease-firm" style={{ transform: `translateX(${at * 100}%)` }} />
      {CHOICES.map((c) => (
        <label key={c.id} className={`relative grid min-h-11 cursor-pointer place-items-center rounded-full text-[0.9375rem] font-semibold transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-spark ${c.id === choice ? "text-ink" : "text-ash hover:text-bone"}`}>
          <input type="radio" name={name} value={c.id} checked={c.id === choice} onChange={() => choose(c.id)} className="sr-only" />
          {c.label}
        </label>
      ))}
    </fieldset>
  );
}
