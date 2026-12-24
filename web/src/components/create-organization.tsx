"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { decodeEventLog } from "viem";
import { useOperations } from "@/hooks/use-operations";
import { useAddressBook } from "@/hooks/use-payroll";
import { useWorkspace } from "@/hooks/use-workspace";
import { factoryAbi } from "@/lib/abi";
import { FACTORY, FAUCET } from "@/lib/config";
import { AccountButton, WrongChain } from "./connect";
import { Button, ExternalLink } from "./ui/button";
import { Art } from "./ui/art";
import { Light } from "./ui/light";
import { Field } from "./ui/parts";
import { Wordmark } from "./ui/seal";

export function useCreateOrganization() {
  const { run } = useOperations();
  const { select } = useWorkspace();
  const { setName } = useAddressBook();
  return (name: string) =>
    run("Create organization", async ({ send }) => {
      const receipt = await send("Create organization", { address: FACTORY!, abi: factoryAbi, functionName: "createOrganization", args: [] });
      for (const log of receipt.logs) {
        try {
          const event = decodeEventLog({ abi: factoryAbi, data: log.data, topics: log.topics });
          if (event.eventName !== "OrganizationCreated") continue;
          setName(event.args.vault, name);
          select(event.args.vault);
          return event.args.vault;
        } catch {
          // Not a factory event.
        }
      }
      throw new Error("The organization was created, but its address was not found in the receipt. Reload the page.");
    });
}

export function CreateOrganization() {
  const { employers } = useWorkspace();
  const { isBusy } = useOperations();
  const create = useCreateOrganization();
  const [name, setName] = useState("");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void create(name);
  };

  return (
    <div className="relative isolate flex min-h-dvh flex-col overflow-hidden px-5 py-5 sm:px-10">
      <Light tone="volt" className="-z-10 opacity-75" />
      <div className="flex items-center justify-between gap-4">
        <Link href="/" className="inline-flex min-h-11 items-center text-lg"><Wordmark /></Link>
        <AccountButton />
      </div>
      <main className="my-auto grid gap-12 py-14 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:items-center lg:gap-20">
        <div>
          <WrongChain />
          <Art name="empty" priority className="-ml-6 w-[min(17rem,30vh)]" sizes="272px" />
          <h1 className="type-wide wipe text-[clamp(2.5rem,6.4vw,5.5rem)]">Open your payroll vault.</h1>
          <p className="mt-6 max-w-xl text-lg text-bone">
            Your organization gets its own contract on BNB testnet. It holds your payroll funds and checks every payroll against your encrypted limit. Nobody at VEILPAY has a key to it.
          </p>
        </div>
        <form onSubmit={submit} className="grid gap-6 rounded-panel bg-graphite p-6 shadow-[0_24px_60px_-20px_var(--color-shade)] sm:p-9">
          <Field id="org-name" label="Organization name" hint="Saved in this browser only. It never goes on chain.">
            <input id="org-name" className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="Northwind Studio" maxLength={60} autoComplete="organization" />
          </Field>
          <Button type="submit" disabled={isBusy} className="min-h-14 px-7 text-lg!">Create organization</Button>
          <p className="text-sm text-ash">
            Creating it costs a small network fee in test BNB. <ExternalLink href={FAUCET}>Get test BNB</ExternalLink>
          </p>
          {employers.length > 0 && (
            <p className="border-t border-line pt-6">
              This wallet is on a payroll. <Link href="/pay" className="font-semibold underline decoration-spark underline-offset-4">Go to my pay</Link>
            </p>
          )}
        </form>
      </main>
    </div>
  );
}
