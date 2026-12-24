"use client";

import { useCallback, useSyncExternalStore } from "react";

/** One media query. The server's answer is no, and the first render has to agree with it. */
function useMedia(query: string): boolean {
  const subscribe = useCallback((listener: () => void) => {
    const media = window.matchMedia(query);
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
  }, [query]);
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);
}

/** True when the system asks for less motion. */
export const useStill = () => useMedia("(prefers-reduced-motion: reduce)");
export const useNarrow = () => useMedia("(width < 40rem)");
