import Link from "next/link";
import { Access } from "@/components/landing/access";
import { EXAMPLE, money } from "@/components/landing/example";
import { GuardDemo } from "@/components/landing/guard-demo";
import { GrowingSeal } from "@/components/landing/growing-seal";
import { Journey } from "@/components/landing/journey";
import { Stage } from "@/components/landing/stage";
import { Art, type ArtName } from "@/components/ui/art";
import { ButtonLink, ExternalLink } from "@/components/ui/button";
import { Light, type Tone } from "@/components/ui/light";
import { Wordmark } from "@/components/ui/seal";
import { addressUrl, CUSDC, FACTORY, REPO } from "@/lib/config";
import { deployment } from "@/lib/deployment";

const wrap = "mx-auto w-full max-w-[88rem] px-4 sm:px-8";
const headline = "type-wide text-[clamp(2.25rem,5.2vw,4.75rem)]";

export default function LandingPage() {
  return (
    <>
      <header className="relative z-20 px-4 pt-3 sm:px-8">
        <div className="mx-auto flex h-17 max-w-[84rem] items-center justify-between gap-6">
          <Link href="/" className="inline-flex min-h-11 items-center text-xl"><Wordmark /></Link>
          <nav aria-label="Page" className="hidden items-center gap-1 font-medium md:flex [&_a]:inline-flex [&_a]:min-h-11 [&_a]:items-center [&_a]:rounded-full [&_a]:px-4 [&_a]:transition-colors [&_a:hover]:bg-white/10">
            <a href="#guard">Budget Guard</a>
            <a href="#how">How it works</a>
            <a href="#privacy">Who reads what</a>
          </nav>
          <ButtonLink href="/app#connect" variant="secondary">Connect wallet</ButtonLink>
        </div>
      </header>

      <main>
        <Stage />

        <section className={`${wrap} py-24 sm:py-36`}>
          <h2 className={`${headline} max-w-[17ch]`}>Pay in an ordinary token, and you publish the salary.</h2>
          <div className="mt-12 grid gap-4 lg:mt-16 lg:grid-cols-2">
            <Transfer title="USDC" tone="lit-ember" note="The amount stays in the public log for good.">
              <span className="type-wide text-[clamp(3.25rem,8.6vw,8rem)] tabular-nums">{money(EXAMPLE[0]!.amount)}</span>
            </Transfer>
            <Transfer title="cUSDC with VEILPAY" tone="lit-ice" note="The log holds only a reference to an encrypted value.">
              <GrowingSeal handle={EXAMPLE[0]!.handle} className="h-[clamp(5rem,13vw,12rem)] w-full" />
            </Transfer>
          </div>
        </section>

        <GuardDemo />

        <Journey />

        <section id="privacy" className="lit-bone relative py-24 sm:py-36">
          <Access headline={headline} wrap={wrap}>
            <div className="mt-16 grid gap-x-16 gap-y-10 lg:grid-cols-2">
              <div>
                <h3 className="type-title text-2xl">What stays public</h3>
                <p className="mt-3 max-w-xl text-lg">Wallet addresses, the time of each payroll, the number of people in it, and any amount you convert between USDC and cUSDC. VEILPAY hides amounts. It does not hide who takes part.</p>
              </div>
              <div>
                <h3 className="type-title text-2xl">What you can check yourself</h3>
                <p className="mt-3 max-w-xl text-lg">The Privacy Center shows your own organization through each of these eyes. Every answer comes from the access list on chain.</p>
                {deployment.demoVault && <p className="mt-4 font-semibold"><ExternalLink href={addressUrl(deployment.demoVault)}>Look at a real payroll vault on BscScan</ExternalLink></p>}
              </div>
            </div>
          </Access>
        </section>

        <section className={`${wrap} grid gap-4 py-24 sm:py-36 lg:grid-cols-2`}>
          <Audience art="jar" tone="volt" title="If you run payroll" cta="Create an organization" href="/app#connect" points={["Up to 16 people in one transaction. All are paid, or none.", "Paste your team and the amounts from a spreadsheet.", "Hand over payroll without handing over your budget.", "Funds sit in a contract only your organization controls."]} />
          <Audience art="payslip" tone="ice" title="If you are on it" cta="See my pay" href="/pay#connect" points={["Your wallet opens your payslips. There is no account.", "Colleagues cannot look up what you earn.", "Save any payslip as a PDF.", "Check each payment against its transaction."]} />
        </section>
      </main>

      <footer className="dawn relative overflow-hidden pt-20 sm:pt-28">
        <div className={`${wrap} relative flex flex-col items-center text-center`}>
          <h2 className="type-wide text-[clamp(2.5rem,7vw,6.5rem)]">Keep payday private.</h2>
          <ButtonLink href="/app#connect" className="mt-9 min-h-14 px-8 text-lg!">Connect wallet</ButtonLink>
        </div>
        <div className={`${wrap} relative flex flex-wrap items-end justify-between gap-x-10 gap-y-4 pt-56 pb-8 text-graphite sm:pt-72`}>
          <p className="font-medium">Runs on BNB Smart Chain testnet with test tokens. Not audited.</p>
          <div className="flex flex-wrap gap-x-7 font-medium [&_a]:inline-flex [&_a]:min-h-11 [&_a]:items-center [&_a]:decoration-graphite/50 [&_a:focus-visible]:outline-graphite [&_a:hover]:decoration-graphite">
            {REPO && <ExternalLink href={REPO}>Source code</ExternalLink>}
            {FACTORY && <ExternalLink href={addressUrl(FACTORY)}>Factory contract</ExternalLink>}
            <ExternalLink href={addressUrl(CUSDC)}>cUSDC contract</ExternalLink>
            <ExternalLink href="https://docs.zama.org/protocol">Zama Protocol</ExternalLink>
          </div>
        </div>
      </footer>
    </>
  );
}

function Transfer({ title, tone, note, children }: { title: string; tone: string; note: string; children: React.ReactNode }) {
  return (
    <article className={`grain relative flex min-h-[23rem] flex-col justify-between gap-10 overflow-hidden rounded-panel p-6 sm:min-h-[30rem] sm:p-10 ${tone}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h3 className="type-title text-2xl">{title}</h3>
        <p className="type-narrow font-medium">Example transfer to {EXAMPLE[0]!.address}</p>
      </div>
      <div className="flex min-h-[clamp(5rem,13vw,12rem)] items-center">{children}</div>
      <p className="max-w-sm text-lg font-medium">{note}</p>
    </article>
  );
}

function Audience({ art, tone, title, points, cta, href }: { art: ArtName; tone: Tone; title: string; points: string[]; cta: string; href: string }) {
  return (
    <article className="panel flex flex-col overflow-hidden p-6 sm:p-10">
      <Light tone={tone} />
      <Art name={art} className="relative -mt-4 ml-auto w-[min(21rem,70%)] sm:-mb-10" />
      <h2 className="type-wide relative text-[clamp(2rem,3.8vw,3.5rem)]">{title}</h2>
      <ul className="relative mt-6 grid max-w-md gap-3 text-lg text-[#d3d8db]">{points.map((p) => <li key={p}>{p}</li>)}</ul>
      <div className="relative mt-9"><ButtonLink href={href} className="min-h-14 px-8 text-lg!">{cta}</ButtonLink></div>
    </article>
  );
}
