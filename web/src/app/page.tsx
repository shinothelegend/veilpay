import Link from "next/link";
import type { ReactNode } from "react";
import { EXAMPLE, money } from "@/components/landing/example";
import { GuardDemo } from "@/components/landing/guard-demo";
import { Veil } from "@/components/landing/veil";
import { ButtonLink, ExternalLink } from "@/components/ui/button";
import { Seal, Wordmark } from "@/components/ui/seal";
import { addressUrl, CUSDC, FACTORY, REPO } from "@/lib/config";
import { deployment } from "@/lib/deployment";

const wrap = "mx-auto w-full max-w-[84rem] px-5 sm:px-10";

export default function LandingPage() {
  return (
    <>
      <header className={`${wrap} flex items-center justify-between gap-6 py-5`}>
        <Link href="/" className="inline-flex min-h-11 items-center text-xl"><Wordmark /></Link>
        <nav aria-label="Page" className="hidden items-center gap-8 font-medium md:flex">
          <a href="#guard" className="inline-flex min-h-11 items-center hover:text-volt">Budget Guard</a>
          <a href="#how" className="inline-flex min-h-11 items-center hover:text-volt">How it works</a>
          <a href="#privacy" className="inline-flex min-h-11 items-center hover:text-volt">Who reads what</a>
        </nav>
        <ButtonLink href="/app#connect">Connect wallet</ButtonLink>
      </header>

      <main>
        <section className={`${wrap} grid gap-x-16 gap-y-14 pt-10 pb-24 sm:pt-16 lg:min-h-[calc(100dvh-5.5rem)] lg:grid-cols-[minmax(0,1.12fr)_minmax(0,1fr)] lg:items-center lg:pt-4 lg:pb-16`}>
          <div>
            <h1 className="type-wide text-[clamp(2.375rem,5.5vw,5.5rem)] whitespace-nowrap">
              <span className="block">Your payroll.</span>
              <span className="block">Your numbers.</span>
              <span className="block">Nobody else&apos;s.</span>
            </h1>
            <p className="mt-8 max-w-[34rem] text-lg text-ash sm:text-xl">
              VEILPAY pays your team on BNB Chain with amounts that stay encrypted, even while the contract adds them up and checks them against your budget.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <ButtonLink href="/app#connect" className="min-h-14 px-8 text-lg">Connect wallet</ButtonLink>
              <ButtonLink href="/pay#connect" variant="quiet" className="min-h-14">See my pay</ButtonLink>
            </div>
          </div>
          <Veil />
        </section>

        <section className="border-t border-line py-24 sm:py-32">
          <div className={wrap}>
            <h2 className="type-title max-w-4xl text-[clamp(2rem,4.4vw,3.75rem)]">Pay people with an ordinary token, and you publish their salary.</h2>
            <div className="mt-14 grid gap-x-16 gap-y-14 lg:grid-cols-2">
              <Transfer title="Ordinary USDC transfer" note="The amount is in the public log for good. Colleagues, competitors and strangers can look it up.">
                <span className="type-figure text-[clamp(2.5rem,6vw,4.5rem)] font-semibold text-flame">{money(EXAMPLE[0]!.amount)}</span>
              </Transfer>
              <Transfer title="VEILPAY transfer in cUSDC" note="The log holds a reference to an encrypted value. Without permission, that is all anyone gets.">
                <Seal handle={EXAMPLE[0]!.handle} bars={30} className="text-[clamp(2.5rem,6vw,4.5rem)] text-ice" />
              </Transfer>
            </div>
          </div>
        </section>

        <section id="guard" className="on-volt scroll-mt-0 bg-volt py-20 text-graphite sm:py-28">
          <div className={wrap}>
            <div className="mb-14 grid gap-x-16 gap-y-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:items-end">
              <h2 className="type-wide text-[clamp(2.5rem,6.4vw,6rem)]">A budget that checks itself, blindfolded.</h2>
              <p className="max-w-xl text-lg font-medium">
                The Budget Guard compares an encrypted payroll with an encrypted limit. If it does not fit, the contract cannot pay it. Your payroll manager learns yes or no, and never the limit.
              </p>
            </div>
            <GuardDemo />
            <p className="mt-6 max-w-2xl font-medium">Try it as the manager. This demo runs the rule in your browser with example numbers and no encryption. In the app, the contract runs it on encrypted values.</p>
          </div>
        </section>

        <section id="how" className="py-24 sm:py-32">
          <div className={wrap}>
            <div className="max-w-3xl">
              <h2 className="type-title text-[clamp(2rem,4.4vw,3.75rem)]">Follow one salary.</h2>
              <p className="mt-6 text-lg text-ash">
                Fully homomorphic encryption lets a computer do arithmetic on numbers it cannot read. Zama brings it to BNB Chain. That is how a public contract can total a payroll without learning a single amount in it.
              </p>
            </div>
            <ol className="mt-16 grid lg:grid-cols-5">
              {JOURNEY.map((step, i) => (
                <li key={step.title} className="relative grid content-start gap-4 border-l-2 border-line pb-10 pl-7 lg:border-l-0 lg:pr-7 lg:pb-0 lg:pl-0">
                  <div className="flex h-12 items-center text-2xl">
                    {step.open ? <span className="type-figure font-semibold text-volt">{money(EXAMPLE[0]!.amount)}</span> : <Seal handle={EXAMPLE[0]!.handle} bars={15} className="text-3xl text-ice" />}
                  </div>
                  <span aria-hidden="true" className={`absolute top-4 -left-[0.5625rem] size-4 rounded-full border-4 border-graphite lg:static lg:border-0 ${step.open ? "bg-volt" : "bg-ice"}`} />
                  <span aria-hidden="true" className={`hidden h-0.5 bg-line lg:absolute lg:top-[4.4375rem] lg:right-0 lg:left-4 lg:block ${i === JOURNEY.length - 1 ? "lg:hidden" : ""}`} />
                  <div><h3 className="text-lg font-semibold">{step.title}</h3><p className="mt-1.5 text-ash">{step.text}</p></div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="privacy" className="bg-bone py-24 text-graphite sm:py-32">
          <div className={wrap}>
            <h2 className="type-title max-w-3xl text-[clamp(2rem,4.4vw,3.75rem)]">Everyone reads what they need, and no more.</h2>
            <div className="relative mt-12 overflow-x-auto" tabIndex={0} role="region" aria-label="Who can read which value">
              <table className="w-full min-w-[38rem] text-left">
                <caption className="sr-only">Which role can decrypt which value</caption>
                <thead><tr className="border-b-2 border-graphite align-bottom">
                  <th scope="col" className="py-3 pr-4 font-semibold">Encrypted value</th>
                  {["Owner", "Manager", "Contributor", "Public"].map((h) => <th key={h} scope="col" className="w-[17%] px-2 py-3 font-semibold">{h}</th>)}
                </tr></thead>
                <tbody>
                  {ACCESS.map(([label, ...cells]) => (
                    <tr key={label} className="border-b border-graphite/20">
                      <th scope="row" className="py-4 pr-4 font-medium">{label}</th>
                      {cells.map((cell, i) => (
                        <td key={i} className="px-2 py-4">
                          {cell ? <span className="font-semibold">{cell}</span> : <><Seal handle={EXAMPLE[i % 4]!.handle} bars={9} className="text-xl text-[#75808a]" /><span className="sr-only">Cannot read</span></>}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-16 grid gap-x-16 gap-y-10 lg:grid-cols-2">
              <div>
                <h3 className="type-title text-2xl">What stays public</h3>
                <p className="mt-3 max-w-xl text-lg">Wallet addresses, the time of each payroll, the number of people in it, and any amount you convert between USDC and cUSDC. VEILPAY hides amounts. It does not hide who takes part.</p>
              </div>
              <div>
                <h3 className="type-title text-2xl">What you can check yourself</h3>
                <p className="mt-3 max-w-xl text-lg">The Privacy Center shows your own organization as the public, an administrator and a contributor see it. Every answer comes from the access list on chain.</p>
                {deployment.demoVault && <p className="mt-4 font-semibold"><ExternalLink href={addressUrl(deployment.demoVault)}>Look at a real payroll vault on BscScan</ExternalLink></p>}
              </div>
            </div>
          </div>
        </section>

        <section className="py-24 sm:py-32">
          <div className={`${wrap} grid gap-x-16 gap-y-14 lg:grid-cols-2`}>
            <Audience title="If you run payroll" cta="Create an organization" href="/app#connect" points={["Pay up to 16 people in one transaction. All of them are paid, or none.", "Hand payroll to a manager without handing over your budget.", "Keep your funds in a contract that only your organization controls."]} />
            <Audience title="If you are on it" cta="See my pay" href="/pay#connect" points={["Read your payslips with your own wallet, and no account to create.", "Your colleagues cannot look up what you earn, and you cannot look up theirs.", "Check each payment against its transaction on BscScan."]} />
          </div>
        </section>
      </main>

      <footer className="border-t border-line py-10">
        <div className={`${wrap} flex flex-wrap items-center justify-between gap-x-10 gap-y-5`}>
          <div><Wordmark className="text-lg" /><p className="mt-2 text-sm text-ash">Runs on BNB Smart Chain testnet with test tokens. Not audited.</p></div>
          <div className="flex flex-wrap gap-x-7 text-[0.9375rem] [&_a]:inline-flex [&_a]:min-h-11 [&_a]:items-center">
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

const JOURNEY = [
  { open: true, title: "Your wallet", text: "You type the amount. It exists as a number only here." },
  { open: false, title: "Your browser", text: "It encrypts the amount for one contract and one sender, and proves it did so correctly." },
  { open: false, title: "BNB Smart Chain", text: "The VEILPAY contract checks the proof, then orders the sum, the comparison and the payment." },
  { open: false, title: "Zama's FHE network", text: "It carries out that arithmetic on the encrypted values." },
  { open: true, title: "The person paid", text: "They sign with their wallet. The network checks the access list, then lets only them read it." },
];

const ACCESS: [string, string | null, string | null, string | null, string | null][] = [
  ["Treasury balance", "Reads", null, null, null],
  ["Spending limit", "Reads", null, null, null],
  ["Spent this cycle", "Reads", null, null, null],
  ["Payroll total", "Reads", "If they prepared it", null, null],
  ["Budget verdict", "Reads", "If they prepared it", null, null],
  ["A person's payment", "Reads", "If they prepared it", "Only their own", null],
];

function Transfer({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <div>
      <h3 className="text-lg font-semibold">{title}</h3>
      <dl className="mt-5 border-t border-line text-[0.9375rem]">
        <div className="flex justify-between border-b border-line py-3"><dt className="text-ash">From</dt><dd className="type-narrow">0x7d…c5e1</dd></div>
        <div className="flex justify-between border-b border-line py-3"><dt className="text-ash">To</dt><dd className="type-narrow">{EXAMPLE[0]!.address}</dd></div>
        <div className="pt-4"><dt className="text-ash">Amount</dt><dd className="mt-3 flex h-20 items-center overflow-hidden">{children}</dd></div>
      </dl>
      <p className="mt-4 max-w-md text-ash">{note}</p>
    </div>
  );
}

function Audience({ title, points, cta, href }: { title: string; points: string[]; cta: string; href: string }) {
  return (
    <div className="flex flex-col border-t-2 border-bone pt-6">
      <h2 className="type-title text-[clamp(2rem,3.6vw,3rem)]">{title}</h2>
      <ul className="mt-6 grid gap-4 text-lg text-ash">{points.map((p) => <li key={p}>{p}</li>)}</ul>
      <div className="mt-9"><ButtonLink href={href} className="min-h-14 px-8 text-lg">{cta}</ButtonLink></div>
    </div>
  );
}
