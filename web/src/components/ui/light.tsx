export type Tone = "ice" | "volt" | "ember";

/** The light inside a panel. It changes colour with the state: ice while sealed, warm once open, ember when refused. */
export function Light({ tone, className = "" }: { tone: Tone | null; className?: string }) {
  return (
    <span aria-hidden="true" className={`light ${className}`}>
      {(["ice", "volt", "ember"] as const).map((t) => <i key={t} data-tone={t} data-on={t === tone} />)}
    </span>
  );
}
