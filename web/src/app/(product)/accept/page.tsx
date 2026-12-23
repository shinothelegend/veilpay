"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import type { Address } from "viem";
import { useReadContract, useReadContracts } from "wagmi";
import { AccountButton, ConnectScreen, WrongChain } from "@/components/connect";
import { OperationTray } from "@/components/operation-tray";
import { Art } from "@/components/ui/art";
import { Button, ButtonLink } from "@/components/ui/button";
import { Light } from "@/components/ui/light";
import { AddressLink, Loading } from "@/components/ui/parts";
import { Wordmark } from "@/components/ui/seal";
import { useOperations } from "@/hooks/use-operations";
import { useWorkspace } from "@/hooks/use-workspace";
import { factoryAbi, vaultAbi } from "@/lib/abi";
import { CHAIN_ID, FACTORY } from "@/lib/config";
import { parseAddress, shortAddress } from "@/lib/format";

/** A new owner is not listed anywhere until they accept, so the current owner sends them here. */
export default function AcceptPage() {
  return <Suspense><Accept /></Suspense>;
}

function Accept() {
  const { account } = useWorkspace();
  const organization = parseAddress(useSearchParams().get("organization") ?? "");
  if (!account) return <ConnectScreen art="key" tone="volt" title="Take over payroll.">Connect the wallet that the current owner offered the organization to.</ConnectScreen>;
  return (
    <div className="relative isolate flex min-h-dvh flex-col overflow-hidden px-5 py-5 sm:px-10">
      <Light tone="volt" className="-z-10 opacity-75" />
      <header className="flex items-center justify-between gap-4">
        <Link href="/" className="inline-flex min-h-11 items-center text-xl"><Wordmark /></Link>
        <AccountButton />
      </header>
      <main className="my-auto flex flex-col items-center py-8 text-center">
        <WrongChain />
        <Art name="key" priority className="w-[min(18rem,34vh)]" sizes="288px" />
        {organization ? <Offer organization={organization} account={account} /> : <Message title="This link is incomplete.">Ask the current owner to copy it again from their Settings.</Message>}
      </main>
      <OperationTray />
    </div>
  );
}

function Message({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <>
      <h1 className="type-wide mt-4 text-[clamp(2.25rem,5.6vw,5rem)]">{title}</h1>
      <div className="mt-5 max-w-lg text-lg text-bone">{children}</div>
      {action && <div className="mt-8 flex flex-wrap justify-center gap-3">{action}</div>}
    </>
  );
}

function Offer({ organization, account }: { organization: Address; account: Address }) {
  const router = useRouter();
  const { select } = useWorkspace();
  const { run, isBusy } = useOperations();
  // A page address can name any contract. Only a vault that the factory made is a VEILPAY organization.
  const known = useReadContract({ address: FACTORY ?? undefined, abi: factoryAbi, chainId: CHAIN_ID, functionName: "isVault", args: [organization] });
  const contract = { address: organization, abi: vaultAbi, chainId: CHAIN_ID } as const;
  const state = useReadContracts({
    allowFailure: false,
    contracts: [{ ...contract, functionName: "owner" }, { ...contract, functionName: "pendingOwner" }],
    query: { enabled: known.data === true },
  });
  const retry = () => { void known.refetch(); void state.refetch(); };

  if (known.data === false) return <Message title="This is not an organization.">No VEILPAY organization exists at {shortAddress(organization)} on BNB testnet.</Message>;
  if (!state.data) {
    return known.isError || state.isError
      ? <Message title="BNB testnet did not answer." action={<Button onClick={retry}>Try again</Button>}>The offer could not be loaded.</Message>
      : <div className="mt-8 w-72"><Loading rows={2} /></div>;
  }
  const [owner, pendingOwner] = state.data;
  if (owner === account) return <Message title="This organization is yours." action={<Button onClick={() => { select(organization); router.push("/app"); }}>Open it</Button>}><AddressLink address={organization} /></Message>;
  if (pendingOwner !== account) {
    return (
      <Message title="Nothing is offered to this wallet." action={<ButtonLink href="/app" variant="bone">Go to my organization</ButtonLink>}>
        You are connected as {shortAddress(account)}. Switch to the wallet that received the offer, or ask the owner, <AddressLink address={owner} />, to offer it again.
      </Message>
    );
  }
  const accept = async () => {
    const receipt = await run("Accept ownership", ({ send }) => send("Accept ownership", { address: organization, abi: vaultAbi, functionName: "acceptOwnership", args: [] }), { vault: organization });
    if (!receipt) return;
    select(organization);
    router.push("/app");
  };
  return (
    <Message title="Take over payroll." action={<Button className="min-h-14 px-8 text-lg!" disabled={isBusy} onClick={() => void accept()}>Accept ownership</Button>}>
      <p><AddressLink address={owner} /> offers you the organization <AddressLink address={organization} />. You will control its treasury, its limit and its people.</p>
      <p className="mt-3 text-base">Amounts of past payrolls stay readable only to those who could read them before.</p>
    </Message>
  );
}
