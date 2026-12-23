"use client";

import { useFigures } from "@/hooks/use-figures";
import { Button } from "./ui/button";

/** One switch for every figure on screen. Covering again needs no signature, which suits screen sharing. */
export function RevealToggle({ className = "" }: { className?: string }) {
  const { open, isUnlocking, unlock, cover, error } = useFigures();
  return (
    <div className={`relative ${className}`}>
      <Button variant={open ? "primary" : "secondary"} disabled={isUnlocking} aria-pressed={open} onClick={() => (open ? cover() : void unlock())} className="px-4">
        <svg viewBox="0 0 18 18" className="size-4.5" fill="currentColor" aria-hidden="true">
          {open ? (
            <><rect x="1" y="3" width="2" height="12" /><rect x="5" y="6" width="2" height="9" /><rect x="9" y="4" width="3" height="11" /><rect x="14" y="7" width="2" height="8" /></>
          ) : (
            <path d="M1 9c2-4 5-6 8-6s6 2 8 6c-2 4-5 6-8 6s-6-2-8-6zm8 3.2a3.2 3.2 0 100-6.4 3.2 3.2 0 000 6.4z" />
          )}
        </svg>
        <span className="max-sm:sr-only">{isUnlocking ? "Sign in your wallet" : open ? "Cover figures" : "Reveal my figures"}</span>
      </Button>
      {error && <p role="alert" className="absolute top-full right-0 z-30 mt-2 w-64 rounded-control border border-flame bg-raised p-3 text-sm">{error}</p>}
    </div>
  );
}
