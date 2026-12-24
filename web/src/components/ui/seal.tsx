/**
 * The seal: a value nobody here can read, drawn from its own on-chain handle.
 * Bytes 0 to 20 of a handle are a hash, so every ciphertext gets its own pattern. It says nothing about the amount.
 */
export function Seal({ handle, bars = 21, className = "", working = false }: { handle: string; bars?: number; className?: string; working?: boolean }) {
  const hex = handle.replace(/^0x/, "").padEnd(42, "0");
  return (
    <span aria-hidden="true" className={`inline-flex items-center gap-[0.09em] ${working ? "seal-working" : ""} ${className}`} style={{ height: "0.86em" }}>
      {Array.from({ length: bars }, (_, i) => {
        const byte = parseInt(hex.slice((i % 21) * 2, (i % 21) * 2 + 2), 16) || 0;
        return (
          <span
            key={i}
            className="block shrink-0 bg-current"
            style={{ "--i": i, width: byte % 3 === 0 ? "0.2em" : "0.1em", height: `${38 + (byte / 255) * 62}%` } as React.CSSProperties}
          />
        );
      })}
    </span>
  );
}

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <svg viewBox="0 0 20 20" className="h-[1.05em] w-[1.05em]" aria-hidden="true">
        <g fill="var(--color-mark)">
          <rect x="0" y="0" width="3" height="20" />
          <rect x="5" y="5" width="3" height="15" />
          <rect x="10" y="11" width="3" height="9" />
          <rect x="15" y="3" width="5" height="17" />
        </g>
      </svg>
      <span className="font-bold" style={{ fontStretch: "120%", letterSpacing: "-0.01em" }}>VEILPAY</span>
    </span>
  );
}
