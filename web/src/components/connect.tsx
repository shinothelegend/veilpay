"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useConnect, useConnection, useConnectors, useDisconnect, useSwitchChain } from "wagmi";
import { useOperations } from "@/hooks/use-operations";
import { useWorkspace } from "@/hooks/use-workspace";
import { addressUrl, CHAIN_ID, FAUCET } from "@/lib/config";
import { explainError } from "@/lib/errors";
import { shortAddress } from "@/lib/format";
import { ThemePicker, ThemeToggle } from "./theme";
import { Button, ExternalLink } from "./ui/button";
import { Art, type ArtName } from "./ui/art";
import { Dialog } from "./ui/dialog";
import { Light, type Tone } from "./ui/light";
import { Notice } from "./ui/parts";
import { Wordmark } from "./ui/seal";

export function ConnectDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const connectors = useConnectors();
  const { mutate: connect, isPending, variables, error } = useConnect();
  // The generic connector duplicates wallets that announce themselves, so it is only offered when none does.
  const announced = connectors.filter((c) => c.id !== "injected");
  const hasInjected = typeof window !== "undefined" && "ethereum" in window;
  const wallets = announced.length > 0 ? announced : hasInjected ? connectors : [];

  return (
    <Dialog open={open} onClose={onClose} title="Connect a wallet">
      {wallets.length > 0 ? (
        <ul className="grid gap-2">
          {wallets.map((connector) => {
            const waiting = isPending && variables && "uid" in variables.connector && variables.connector.uid === connector.uid;
            return (
              <li key={connector.uid}>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => connect({ connector, chainId: CHAIN_ID }, { onSuccess: onClose })}
                  className="flex min-h-15 w-full items-center gap-4 rounded-2xl border border-line px-4 text-left font-semibold transition-colors hover:border-spark disabled:opacity-60"
                >
                  {connector.icon ? <Image src={connector.icon} alt="" width={28} height={28} unoptimized className="size-7 rounded" /> : <span className="size-7 rounded bg-pressed" />}
                  <span className="flex-1">{connector.name === "Injected" ? "Browser wallet" : connector.name}</span>
                  {waiting && <span className="text-sm font-normal text-ash">Confirm in your wallet</span>}
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="grid gap-4 text-ash">
          <p>No wallet was found in this browser. Install one, or open this page in your wallet app&apos;s built-in browser.</p>
          <div className="flex flex-wrap gap-3">
            <Button onClick={() => window.open("https://metamask.io/download", "_blank", "noreferrer")}>Get MetaMask</Button>
            <Button variant="secondary" onClick={() => { window.location.href = `https://metamask.app.link/dapp/${window.location.host}${window.location.pathname}`; }}>
              Open in MetaMask app
            </Button>
          </div>
        </div>
      )}
      {error && <p role="alert" className="mt-4 text-sm text-flame">{explainError(error)}</p>}
      <p className="mt-6 text-sm text-ash">VEILPAY runs on BNB Smart Chain testnet. It never asks for a seed phrase or a private key.</p>
    </Dialog>
  );
}

export function ConnectScreen({ title, art, tone, children }: { title: string; art: ArtName; tone: Tone; children: React.ReactNode }) {
  // The landing page links here with #connect, so its button leads straight to the wallet list.
  const [open, setOpen] = useState(() => window.location.hash === "#connect");
  // Once is enough: after disconnecting, the list must not jump open again.
  useEffect(() => {
    if (window.location.hash === "#connect") window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
  }, []);
  return (
    <div className="relative isolate flex min-h-dvh flex-col overflow-hidden px-5 py-5 sm:px-10">
      <Light tone={tone} className="-z-10 opacity-75" />
      <div className="flex items-center justify-between gap-4">
        <Link href="/" className="inline-flex min-h-11 items-center text-xl"><Wordmark /></Link>
        <ThemeToggle />
      </div>
      <main className="my-auto flex flex-col items-center py-8 text-center">
        <Art name={art} priority className="w-[min(20rem,38vh)]" sizes="320px" />
        <h1 className="type-wide wipe mt-4 text-[clamp(2.5rem,6.6vw,6rem)]">{title}</h1>
        <p className="mt-5 max-w-lg text-lg text-bone">{children}</p>
        <Button className="mt-8 min-h-14 px-8 text-lg!" onClick={() => setOpen(true)}>Connect wallet</Button>
      </main>
      <ConnectDialog open={open} onClose={() => setOpen(false)} />
    </div>
  );
}

export function AccountButton() {
  const { address } = useConnection();
  const { mutate: disconnect } = useDisconnect();
  const [open, setOpen] = useState(false);
  if (!address) return null;
  return (
    <>
      <Button variant="secondary" className="type-narrow px-4" onClick={() => setOpen(true)} aria-label={`Account ${address}`}>
        <span className="size-2 rounded-full bg-volt" aria-hidden="true" />
        {shortAddress(address)}
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Your wallet">
        <p className="type-narrow break-all text-ash">{address}</p>
        <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-[0.9375rem]">
          <ExternalLink href={addressUrl(address)}>View on BscScan</ExternalLink>
          <ExternalLink href={FAUCET}>Get test BNB</ExternalLink>
        </div>
        <p className="mt-7 mb-2 text-[0.9375rem] font-semibold">Appearance</p>
        <ThemePicker name="account-theme" />
        <Button variant="secondary" className="mt-7" onClick={() => { setOpen(false); disconnect({}); }}>Disconnect</Button>
      </Dialog>
    </>
  );
}

export function WrongChain() {
  const { wrongChain } = useWorkspace();
  const { isBusy } = useOperations();
  const { mutate: switchChain, isPending } = useSwitchChain();
  if (!wrongChain) return null;
  return (
    <div className="mb-8">
      <Notice tone="flame" action={<Button disabled={isPending || isBusy} onClick={() => switchChain({ chainId: CHAIN_ID })}>Switch network</Button>}>
        Your wallet is on another network. VEILPAY runs on BNB Smart Chain testnet.
      </Notice>
    </div>
  );
}
