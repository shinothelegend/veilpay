"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

/** Native dialog: focus trap, Escape and inert background come from the browser. */
export function Dialog({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      // Start in the first field. On touch screens that would throw the keyboard over the dialog.
      if (window.matchMedia("(pointer: fine)").matches) dialog.querySelector<HTMLElement>("input.field, select")?.focus();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="m-auto w-[min(32rem,calc(100vw-1.5rem))] max-w-none rounded-panel border border-line bg-raised p-0 opacity-100 transition-[opacity,transform] duration-200 starting:translate-y-3 starting:opacity-0 max-sm:mb-3"
    >
      {open && (
        <div className="p-6 sm:p-8">
          <div className="mb-5 flex items-start justify-between gap-6">
            <h2 id={titleId} className="type-title text-2xl">{title}</h2>
            <button type="button" onClick={onClose} aria-label="Close" className="-mt-2 -mr-3 grid size-11 shrink-0 place-items-center rounded-full text-ash hover:bg-pressed hover:text-bone">
              <svg viewBox="0 0 16 16" className="size-4" stroke="currentColor" strokeWidth="1.75" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" /></svg>
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}
