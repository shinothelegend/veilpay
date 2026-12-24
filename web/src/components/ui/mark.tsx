const TONES = ["lit-volt", "lit-ice", "lit-ember", "bg-ice-dim text-ice"];

/** A person's sign, drawn from their public address, so the same wallet looks the same on every page. */
export function AddressMark({ address, className = "" }: { address: string; className?: string }) {
  const byte = (i: number) => parseInt(address.slice(2 + i * 2, 4 + i * 2), 16) || 0;
  return (
    <span aria-hidden="true" className={`flex size-10 shrink-0 items-center justify-center gap-0.5 rounded-full ${TONES[byte(0) % TONES.length]} ${className}`}>
      {[1, 2, 3, 4].map((i) => <span key={i} className="block bg-current" style={{ width: byte(i) % 3 === 0 ? 5 : 3, height: 7 + (byte(i) / 255) * 13 }} />)}
    </span>
  );
}
