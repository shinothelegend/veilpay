import { ButtonLink } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col justify-center px-5 sm:px-10">
      <h1 className="type-wide text-[clamp(2.5rem,7vw,5rem)]">There is nothing here.</h1>
      <p className="mt-5 max-w-lg text-lg text-ash">This address does not lead to a page. Your payrolls and payslips are safe on chain.</p>
      <div className="mt-8 flex flex-wrap gap-3"><ButtonLink href="/">VEILPAY home</ButtonLink><ButtonLink href="/app" variant="secondary">Open workspace</ButtonLink></div>
    </main>
  );
}
