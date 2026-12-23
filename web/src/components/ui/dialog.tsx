"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

/** Native dialog: focus trap, Escape and inert background come from the browser. */
export function Dialog({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  // What was open last stays for the closing animation, then unmounts, so nothing typed survives in it.
  const [last, setLast] = useState<{ title: string; children: ReactNode } | null>(null);
  if (open && (last === null || last.children !== children || last.title !== title)) setLast({ title, children });

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      // Start in the first field. On touch screens that would throw the keyboard over the dialog.
      if (window.matchMedia("(pointer: fine)").matches) dialog.querySelector<HTMLElement>("input.field, textarea.field, select")?.focus();
    }
    if (open) return;
    if (dialog.open) dialog.close();
    const timer = setTimeout(() => setLast(null), 220);
    return () => clearTimeout(timer);
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="sheet m-auto max-h-[calc(100dvh-1.5rem)] w-[min(32rem,calc(100vw-1.5rem))] max-w-none overflow-y-auto rounded-panel border border-line bg-raised p-0 max-sm:mb-3"
    >
      {last && (
        <div className="p-6 sm:p-8" inert={!open}>
          <div className="mb-5 flex items-start justify-between gap-6">
            <h2 id={titleId} className="type-title text-2xl">{last.title}</h2>
            <button type="button" onClick={onClose} aria-label="Close" className="-mt-2 -mr-3 grid size-11 shrink-0 place-items-center rounded-full text-ash transition-colors hover:bg-pressed hover:text-bone">
              <svg viewBox="0 0 16 16" className="size-4" stroke="currentColor" strokeWidth="1.75" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" /></svg>
            </button>
          </div>
          {last.children}
        </div>
      )}
    </dialog>
  );
}
