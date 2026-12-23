import Image from "next/image";

const ALT = {
  jar: "A ribbed glass jar of coins with a yellow lid",
  empty: "An open, empty glass jar",
  payslip: "A payslip whose amount is hidden behind ribbed glass",
  dial: "A yellow control dial",
  key: "A yellow key",
  people: "Two figures, one of them behind ribbed glass",
};
export type ArtName = keyof typeof ALT;

export function Art({ name, className = "", priority = false, sizes = "(min-width: 1024px) 420px, 60vw" }: { name: ArtName; className?: string; priority?: boolean; sizes?: string }) {
  return <Image src={`/art/${name}.webp`} alt={ALT[name]} width={720} height={720} sizes={sizes} preload={priority} className={`float select-none ${className}`} draggable={false} />;
}
