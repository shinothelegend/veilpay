"use client";

import { useState, type FormEvent } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { AddressLink, Empty, Field, Loading, PageHeader } from "@/components/ui/parts";
import { useOperations } from "@/hooks/use-operations";
import { useAddressBook, useRoster, type Contributor } from "@/hooks/use-payroll";
import { useVault } from "@/hooks/use-workspace";
import { vaultAbi } from "@/lib/abi";
import { formatTime, parseAddress, shortAddress } from "@/lib/format";

export default function ContributorsPage() {
  const vault = useVault();
  const { contributors, isPending, isError, refetch } = useRoster(vault.address);
  const { nameOf, setName } = useAddressBook();
  const { run, isBusy } = useOperations();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Contributor | null>(null);
  const isOwner = vault.role === "owner";
  const active = contributors.filter((c) => c.active);
  const inactive = contributors.filter((c) => !c.active);

  const setActive = (c: Contributor, on: boolean) => {
    setEditing(null);
    const label = on ? "Reactivate contributor" : "Deactivate contributor";
    void run(label, ({ send }) =>
      on
        ? send(label, { address: vault.address, abi: vaultAbi, functionName: "addContributors", args: [[c.address]] })
        : send(label, { address: vault.address, abi: vaultAbi, functionName: "deactivateContributor", args: [c.address] }), { vault: vault.address });
  };

  const list = (people: Contributor[]) => (
    <ul className="rows">
      {people.map((c) => (
        <li key={c.address} className="grid min-h-16 grid-cols-[minmax(0,1fr)_auto] items-center gap-5 border-b border-line py-3">
          <div className="min-w-0">
            <p className={`truncate font-semibold ${c.active ? "" : "text-ash"}`}>{nameOf(c.address) ?? shortAddress(c.address)}</p>
            <p className="text-sm text-ash"><AddressLink address={c.address} /><span className="max-sm:hidden">, added {formatTime(c.addedAt)}</span></p>
          </div>
          <Button variant="quiet" onClick={() => setEditing(c)} aria-label={`Edit ${nameOf(c.address) ?? c.address}`}>Edit</Button>
        </li>
      ))}
    </ul>
  );

  return (
    <>
      <PageHeader title="Contributors" action={isOwner && contributors.length > 0 && <Button onClick={() => setAdding(true)}>Add contributors</Button>}>
        The people you pay. Their wallet addresses are public on chain. The names you give them stay in this browser.
      </PageHeader>
      {isPending ? <Loading rows={4} /> : isError ? (
        <Empty title="BNB testnet did not answer" action={<Button onClick={() => void refetch()}>Try again</Button>}>The list could not be loaded.</Empty>
      ) : contributors.length === 0 ? (
        <Empty art="people" title="Nobody here yet" action={isOwner && <Button onClick={() => setAdding(true)}>Add contributors</Button>}>
          {isOwner ? "Add a wallet address for each person you pay." : "The owner adds contributors."}
        </Empty>
      ) : (
        <>
          {list(active)}
          {active.length > 0 && vault.role !== "former" && <ButtonLink href="/app/payroll/new" variant="secondary" className="mt-6">New payroll</ButtonLink>}
          {inactive.length > 0 && <section className="mt-14"><h2 className="type-title mb-4 text-2xl">Inactive</h2>{list(inactive)}</section>}
        </>
      )}

      <AddDialog open={adding} onClose={() => setAdding(false)} existing={contributors} />
      <Dialog open={editing !== null} onClose={() => setEditing(null)} title={editing ? nameOf(editing.address) ?? shortAddress(editing.address) : ""}>
        {editing && (
          <form
            onSubmit={(e) => { e.preventDefault(); setName(editing.address, String(new FormData(e.currentTarget).get("name") ?? "")); setEditing(null); }}
            className="grid gap-6"
          >
            <p className="type-narrow break-all text-ash">{editing.address}</p>
            <Field id="edit-name" label="Name" hint="Saved in this browser only.">
              <input id="edit-name" name="name" className="field" defaultValue={nameOf(editing.address) ?? ""} maxLength={60} autoComplete="off" />
            </Field>
            <div className="flex flex-wrap gap-3">
              <Button type="submit">Save name</Button>
              {isOwner && (editing.active
                ? <Button variant="danger" disabled={isBusy} onClick={() => setActive(editing, false)}>Deactivate</Button>
                : <Button variant="secondary" disabled={isBusy} onClick={() => setActive(editing, true)}>Reactivate</Button>)}
            </div>
            {isOwner && editing.active && <p className="text-sm text-ash">Deactivating keeps them out of new payrolls. Their past payslips stay readable to them, and a payroll already waiting still includes them.</p>}
          </form>
        )}
      </Dialog>
    </>
  );
}

interface Row { name: string; address: string }
const blank: Row = { name: "", address: "" };

function AddDialog({ open, onClose, existing }: { open: boolean; onClose: () => void; existing: Contributor[] }) {
  const vault = useVault();
  const { run, isBusy } = useOperations();
  const { setMany } = useAddressBook();
  const [rows, setRows] = useState<Row[]>([blank]);
  const update = (i: number, change: Partial<Row>) => setRows((all) => all.map((r, j) => (j === i ? { ...r, ...change } : r)));

  const parsed = rows.map((r) => parseAddress(r.address));
  const problem = (i: number): string | null => {
    if (!rows[i]!.address.trim()) return null;
    const address = parsed[i];
    if (!address) return "This is not a wallet address.";
    if (address === vault.address) return "This is your organization's own contract.";
    if (parsed.indexOf(address) !== i) return "This address is listed twice.";
    if (existing.some((c) => c.address === address)) return "Already on your list.";
    return null;
  };
  const filled = rows.flatMap((r, i) => (r.address.trim() ? [{ ...r, i }] : []));
  const ready = filled.length > 0 && filled.every(({ i }) => problem(i) === null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    const people = filled.map(({ name, i }) => [parsed[i]!, name] as [`0x${string}`, string]);
    setMany(people);
    setRows([blank]);
    onClose();
    void run("Add contributors", ({ send }) =>
      send("Add contributors", { address: vault.address, abi: vaultAbi, functionName: "addContributors", args: [people.map(([a]) => a)] }), { vault: vault.address });
  };

  return (
    <Dialog open={open} onClose={onClose} title="Add contributors">
      <form onSubmit={submit} className="grid gap-5">
        {rows.map((row, i) => {
          const error = problem(i);
          return (
            <fieldset key={i} className="grid gap-3 border-b border-line pb-5">
              <legend className="sr-only">Person {i + 1}</legend>
              <Field id={`name-${i}`} label="Name" hint={i === 0 ? "Optional. Saved in this browser only." : undefined}>
                <input id={`name-${i}`} className="field" value={row.name} onChange={(e) => update(i, { name: e.target.value })} maxLength={60} autoComplete="off" />
              </Field>
              <Field id={`address-${i}`} label="Wallet address" error={error}>
                <input id={`address-${i}`} className="field type-narrow" value={row.address} onChange={(e) => update(i, { address: e.target.value })} placeholder="0x" spellCheck={false} autoComplete="off" aria-invalid={Boolean(error)} aria-describedby={error ? `address-${i}-note` : undefined} />
              </Field>
            </fieldset>
          );
        })}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={!ready || isBusy}>{filled.length > 1 ? `Add ${filled.length} contributors` : "Add contributor"}</Button>
          {rows.length < 16 && <Button variant="secondary" onClick={() => setRows((all) => [...all, blank])}>Another person</Button>}
        </div>
      </form>
    </Dialog>
  );
}
