import { Art } from "@/components/ui/art";
import { ButtonLink } from "@/components/ui/button";
import { Light } from "@/components/ui/light";

export default function NotFound() {
  return (
    <main className="relative isolate flex min-h-dvh flex-col items-center justify-center overflow-hidden px-5 py-10 text-center">
      <Light tone="ember" className="-z-10" />
      <Art name="empty" priority className="w-[min(20rem,40vh)]" sizes="320px" />
      <h1 className="type-wide mt-4 text-[clamp(2.5rem,7vw,6rem)]">There is nothing here.</h1>
      <p className="mt-4 max-w-lg text-lg text-bone">Your payrolls and payslips are still on chain.</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3"><ButtonLink href="/">VEILPAY home</ButtonLink><ButtonLink href="/app" variant="bone">Open workspace</ButtonLink></div>
    </main>
  );
}
