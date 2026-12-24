"use client";

import { useFigures } from "@/hooks/use-figures";

/** The light over the whole workspace: cool while figures are covered, warm while they are open. A quiet reminder of which. */
export function Ambient() {
  const { open } = useFigures();
  return (
    <div aria-hidden="true" className="ambient print:hidden">
      <i data-on={!open} />
      <i data-on={open} />
    </div>
  );
}
