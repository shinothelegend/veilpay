"use client";

import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { useReadContract } from "wagmi";
import { useRevokePermits } from "@zama-fhe/react-sdk";
import { useCreateOrganization } from "@/components/create-organization";
import { useVaultName } from "@/components/shell";
import { ThemePicker } from "@/components/theme";
import { Button, ExternalLink } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { AddressLink, Field, Loading, Notice, PageHeader } from "@/components/ui/parts";
import { useFigures, useIdleMinutes } from "@/hooks/use-figures";
import { useOperations } from "@/hooks/use-operations";
import { useAddressBook } from "@/hooks/use-payroll";
import { useVault, useWorkspace } from "@/hooks/use-workspace";
import { vaultAbi } from "@/lib/abi";
import { ACL, CHAIN_ID, CUSDC, FACTORY, REPO, USDC } from "@/lib/config";
import { explainError } from "@/lib/errors";
import { BAD_ADDRESS, parseAddress, plural, shortAddress } from "@/lib/format";
import { saveFile } from "@/lib/import";

const ZERO = "0x0000000000000000000000000000000000000000";

export default function SettingsPage() {
  const vault = useVault();
  const { account } = useWorkspace();
  const vaultName = useVaultName();
  const { nameOf, setName } = useAddressBook();
  const { isBusy, run } = useOperations();
  const create = useCreateOrganization();
  const [saved, setSaved] = useState(false);
  const isOwner = vault.role === "owner";
  const offeredToMe = vault.pendingOwner === account;

  return (
    <>
      <PageHeader title="Settings" />
      {offeredToMe && (
        <div className="mb-10">
          <Notice tone="volt" action={<Button disabled={isBusy} onClick={() => void run("Accept ownership", ({ send }) => send("Accept ownership", { address: vault.address, abi: vaultAbi, functionName: "acceptOwnership", args: [] }), { vault: vault.address })}>Accept ownership</Button>}>
            {vaultName(vault.address)} was offered to this wallet.
          </Notice>
        </div>
      )}

      <Section title="Organization name" text="Shown to you in this browser. It is not on chain.">
        <form key={vault.address} className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); setName(vault.address, String(new FormData(e.currentTarget).get("name") ?? "")); setSaved(true); }}>
          <div className="min-w-60 flex-1"><Field id="vault-name" label="Name"><input id="vault-name" name="name" className="field" defaultValue={nameOf(vault.address) ?? ""} onChange={() => setSaved(false)} maxLength={60} autoComplete="organization" /></Field></div>
          <Button type="submit" variant="secondary">{saved ? "Saved" : "Save name"}</Button>
        </form>
      </Section>

      <Managers isOwner={isOwner} />

      <Section title="Your decryption permit" text="A signature that lets this browser ask for the figures your wallet may read. It lasts one day.">
        <Permit />
      </Section>

      <Section title="Cover figures by themselves" text="For when you walk away with a payroll on screen. Revealing them again needs no new signature while your permit lasts.">
        <CoverAfter />
      </Section>

      <Section title="Appearance" text="System follows your device.">
        <ThemePicker name="settings-theme" />
      </Section>

      <Section title="Names on this device" text="Move your contributor names to another browser with a file. It holds names and addresses, and no amounts.">
        <Names />
      </Section>

      {isOwner && <Ownership />}

      <Section title="Another organization" text="One wallet can own several. Each has its own treasury, limit and people.">
        <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); const form = e.currentTarget; void create(String(new FormData(form).get("name") ?? "")); form.reset(); }}>
          <div className="min-w-60 flex-1"><Field id="new-org" label="Name"><input id="new-org" name="name" className="field" maxLength={60} autoComplete="off" /></Field></div>
          <Button type="submit" variant="secondary" disabled={isBusy}>Create organization</Button>
        </form>
      </Section>

      <Section title="Contracts" text="BNB Smart Chain testnet, chain 97.">
        <dl className="rows text-[0.9375rem]">
          {([["This organization", vault.address], ["VEILPAY factory", FACTORY!], ["cUSDC, confidential test token", CUSDC], ["USDC, test token", USDC], ["Zama access control list", ACL]] as const).map(([label, address]) => (
            <div key={label} className="flex items-center justify-between gap-6 border-b border-line py-3"><dt className="text-ash">{label}</dt><dd><AddressLink address={address} /></dd></div>
          ))}
        </dl>
        {REPO && <p className="mt-5"><ExternalLink href={REPO}>Read the source code</ExternalLink></p>}
      </Section>
    </>
  );
}

function Section({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <section className="grid gap-x-16 gap-y-6 border-b border-line py-10 last:border-0 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
      <div><h2 className="type-title text-xl">{title}</h2><p className="mt-2 text-[0.9375rem] text-ash">{text}</p></div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

function Managers({ isOwner }: { isOwner: boolean }) {
  const vault = useVault();
  const { run, isBusy } = useOperations();
  const { nameOf, setName } = useAddressBook();
  const { data: managers, isPending, isError } = useReadContract({ address: vault.address, abi: vaultAbi, chainId: CHAIN_ID, functionName: "managers" });
  const [value, setValue] = useState("");
  const [removing, setRemoving] = useState<`0x${string}` | null>(null);
  const address = parseAddress(value);
  const error = !value.trim() ? null : !address ? BAD_ADDRESS : address === vault.owner ? "The owner can already do everything a manager can." : managers?.includes(address) ? "Already a manager." : null;

  const set = (who: `0x${string}`, enabled: boolean) => {
    const title = enabled ? "Add payroll manager" : "Remove payroll manager";
    void run(title, ({ send }) => send(title, { address: vault.address, abi: vaultAbi, functionName: "setManager", args: [who, enabled] }), { vault: vault.address });
  };
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!address || error) return;
    const name = String(new FormData(e.currentTarget).get("manager-name") ?? "");
    if (name.trim()) setName(address, name);
    e.currentTarget.reset();
    setValue("");
    set(address, true);
  };

  return (
    <Section title="Payroll managers" text="Managers prepare and pay payrolls. They learn whether a payroll fits the budget. They cannot read the limit, the spending or the treasury.">
      {isPending ? <Loading rows={2} /> : isError && !managers ? <Notice tone="flame">BNB testnet did not answer, so the managers are not listed. Reload the page to try again.</Notice> : (
        <ul className="rows">
          <li className="flex min-h-14 items-center justify-between gap-4 border-b border-line py-2"><span>{nameOf(vault.owner) ?? "Owner"} <AddressLink address={vault.owner} className="ml-2 text-ash" /></span><span className="text-sm text-ash">Owner</span></li>
          {managers?.map((m) => (
            <li key={m} className="flex min-h-14 items-center justify-between gap-4 border-b border-line py-2">
              <span className="min-w-0 truncate">{nameOf(m) ?? "Manager"} <AddressLink address={m} className="ml-2 text-ash" /></span>
              {isOwner && <Button variant="quiet" disabled={isBusy} onClick={() => setRemoving(m)} aria-label={`Remove ${nameOf(m) ?? m}`}>Remove</Button>}
            </li>
          ))}
        </ul>
      )}
      {isOwner && (
        <form onSubmit={submit} className="mt-6 grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <Field id="manager-name" label="Name"><input id="manager-name" name="manager-name" className="field" maxLength={60} autoComplete="off" /></Field>
          <Field id="manager" label="Wallet address" error={error}><input id="manager" className="field type-narrow" value={value} onChange={(e) => setValue(e.target.value)} placeholder="0x" spellCheck={false} autoComplete="off" aria-invalid={Boolean(error)} aria-describedby={error ? "manager-note" : undefined} /></Field>
          <Button type="submit" variant="secondary" disabled={!address || Boolean(error) || isBusy} className="justify-self-start">Add manager</Button>
        </form>
      )}
      <Dialog open={removing !== null} onClose={() => setRemoving(null)} title="Remove this manager?">
        <p className="text-ash">{removing && (nameOf(removing) ?? shortAddress(removing))} can no longer submit or pay payrolls. They keep access to the amounts of payrolls they already submitted, because decryption rights cannot be revoked.</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button variant="danger" onClick={() => { if (removing) set(removing, false); setRemoving(null); }}>Remove manager</Button>
          <Button variant="secondary" onClick={() => setRemoving(null)}>Keep them</Button>
        </div>
      </Dialog>
    </Section>
  );
}

function CopyLink({ path }: { path: string }) {
  const [copied, setCopied] = useState(false);
  const link = `${window.location.origin}${path}`;
  return (
    <div className="flex flex-wrap gap-3">
      <input readOnly aria-label="Link for the new owner" className="field type-narrow min-w-0 flex-1 basis-60" value={link} onFocus={(e) => e.target.select()} />
      <Button onClick={() => void navigator.clipboard.writeText(link).then(() => setCopied(true), () => setCopied(false))}>{copied ? "Copied" : "Copy link"}</Button>
    </div>
  );
}

function Permit() {
  const { cover, open } = useFigures();
  const { mutateAsync: revoke, isPending } = useRevokePermits();
  const [message, setMessage] = useState<string | null>(null);
  return (
    <>
      <Button variant="secondary" disabled={isPending} onClick={async () => {
        try {
          await revoke();
          cover();
          setMessage("Permit removed from this browser. Revealing figures will ask for a new signature.");
        } catch (e) {
          setMessage(explainError(e));
        }
      }}>Remove permit</Button>
      <p role="status" className="mt-3 text-sm text-ash">{message ?? (open ? "Figures are revealed right now." : "Figures are covered right now.")}</p>
    </>
  );
}

function CoverAfter() {
  const [minutes, setMinutes] = useIdleMinutes();
  return (
    <label className="grid max-w-sm gap-2 text-[0.9375rem] font-semibold">
      Without any activity
      <select className="field text-base font-normal" value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
        {[1, 5, 15].map((m) => <option key={m} value={m}>After {plural(m, "minute")}</option>)}
        <option value={0}>Never</option>
      </select>
    </label>
  );
}

function Names() {
  const { names, setMany } = useAddressBook();
  const input = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<string | null>(null);

  const download = () => {
    saveFile("veilpay-names.json", "application/json", JSON.stringify(names, null, 2));
  };
  const load = async (file: File | undefined) => {
    if (!file) return;
    try {
      const data: unknown = JSON.parse(await file.text());
      const entries = Object.entries(data as object).filter((e): e is [string, string] => parseAddress(e[0]) !== null && typeof e[1] === "string").map(([a, n]) => [a, n.slice(0, 60)] as [string, string]);
      if (entries.length === 0) throw new Error();
      setMany(entries);
      setMessage(`${plural(entries.length, "name")} loaded.`);
    } catch {
      setMessage("This file holds no VEILPAY names. Choose a file saved from this page.");
    }
  };
  return (
    <>
      <div className="flex flex-wrap gap-3">
        <Button variant="secondary" disabled={Object.keys(names).length === 0} onClick={download}>Save names to a file</Button>
        <Button variant="secondary" onClick={() => input.current?.click()}>Load names</Button>
        <input ref={input} type="file" accept="application/json" className="hidden" onChange={(e) => { void load(e.target.files?.[0]); e.target.value = ""; }} />
      </div>
      {message && <p role="status" className="mt-3 text-sm text-ash">{message}</p>}
    </>
  );
}

function Ownership() {
  const vault = useVault();
  const { run, isBusy } = useOperations();
  const [value, setValue] = useState("");
  const address = parseAddress(value);
  const error = !value.trim() ? null : !address ? BAD_ADDRESS : address === vault.owner ? "This wallet is already the owner." : null;
  const offer = (to: `0x${string}`, title: string) =>
    void run(title, ({ send }) => send(title, { address: vault.address, abi: vaultAbi, functionName: "transferOwnership", args: [to] }), { vault: vault.address });

  return (
    <Section title="Transfer ownership" text="The new owner has to accept. They gain access to the treasury, the limit and the spending, but not to the amounts of past payrolls. You keep access to every figure you could read before.">
      {vault.pendingOwner !== ZERO ? (
        <div className="grid gap-4">
          <p>Waiting for <AddressLink address={vault.pendingOwner} /> to accept. Send them this link, and ask them to open it with that wallet.</p>
          <CopyLink path={`/accept?organization=${vault.address}`} />
          <Button variant="secondary" className="justify-self-start" disabled={isBusy} onClick={() => offer(ZERO, "Withdraw the ownership offer")}>Withdraw offer</Button>
        </div>
      ) : (
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); if (address && !error) { setValue(""); offer(address, "Offer ownership"); } }}>
          <Field id="new-owner" label="New owner's wallet address" error={error}><input id="new-owner" className="field type-narrow" value={value} onChange={(e) => setValue(e.target.value)} placeholder="0x" spellCheck={false} autoComplete="off" aria-invalid={Boolean(error)} aria-describedby={error ? "new-owner-note" : undefined} /></Field>
          <Button type="submit" variant="danger" disabled={!address || Boolean(error) || isBusy} className="justify-self-start">Offer ownership</Button>
        </form>
      )}
    </Section>
  );
}
