"use client";

import { useState, type FormEvent } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { AddressLink, Empty, Field, Loading, PageHeader } from "@/components/ui/parts";
import { AddressMark } from "@/components/ui/mark";
import { useOperations } from "@/hooks/use-operations";
import { useAddressBook, useRoster, type Contributor } from "@/hooks/use-payroll";
import { useVault } from "@/hooks/use-workspace";
import { vaultAbi } from "@/lib/abi";
import { BAD_ADDRESS, formatTime, parseAddress, plural, shortAddress } from "@/lib/format";
import { readPeople } from "@/lib/import";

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
        <li key={c.address} className="grid min-h-18 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 border-b border-line py-3">
          <AddressMark address={c.address} className={c.active ? "" : "opacity-40 grayscale"} />
          <div className="min-w-0">
            <p className={`truncate font-semibold ${c.active ? "" : "text-ash"}`}>{nameOf(c.address) ?? <AddressLink address={c.address} />}</p>
            <p className="text-sm text-ash">{nameOf(c.address) && <><AddressLink address={c.address} /><span className="max-sm:hidden">, </span></>}<span className={nameOf(c.address) ? "max-sm:hidden" : ""}>added {formatTime(c.addedAt)}</span></p>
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
      {isPending ? <Loading rows={4} /> : isError && contributors.length === 0 ? (
        <Empty title="BNB testnet did not answer" action={<Button onClick={() => void refetch()}>Try again</Button>}>The list could not be loaded.</Empty>
      ) : contributors.length === 0 ? (
        <Empty art="people" title="Nobody here yet" action={isOwner && <Button onClick={() => setAdding(true)}>Add contributors</Button>}>
          {isOwner ? "Add a wallet address for each person you pay." : "The owner adds contributors."}
        </Empty>
      ) : (
        <>
          {active.length > 0 ? list(active) : <Empty art="people" title="Nobody is active">Reactivate someone below, or add a new person.</Empty>}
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
/** Keeps one transaction well inside a block. */
const MOST = 40;

function AddDialog({ open, onClose, existing }: { open: boolean; onClose: () => void; existing: Contributor[] }) {
  const vault = useVault();
  const { run, isBusy } = useOperations();
  const { setMany } = useAddressBook();
  const [rows, setRows] = useState<Row[]>([blank]);
  const [pasting, setPasting] = useState(false);
  const [unread, setUnread] = useState<string[]>([]);
  const [skipped, setSkipped] = useState(0);
  const update = (i: number, change: Partial<Row>) => setRows((all) => all.map((r, j) => (j === i ? { ...r, ...change } : r)));

  const parsed = rows.map((r) => parseAddress(r.address));
  const problem = (i: number): string | null => {
    if (!rows[i]!.address.trim()) return null;
    const address = parsed[i];
    if (!address) return BAD_ADDRESS;
    if (address === vault.address) return "This is your organization's own contract.";
    if (parsed.indexOf(address) !== i) return "This address is listed twice.";
    const known = existing.find((c) => c.address === address);
    if (known) return known.active ? "Already on your list." : "Already on your list, under Inactive. Reactivate them there.";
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
    setUnread([]);
    setSkipped(0);
    onClose();
    void run("Add contributors", ({ send }) =>
      send("Add contributors", { address: vault.address, abi: vaultAbi, functionName: "addContributors", args: [people.map(([a]) => a)] }), { vault: vault.address });
  };

  const take = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const { people, unread } = readPeople(String(new FormData(e.currentTarget).get("list") ?? ""));
    // Someone who is on the list already, or twice in the pasted one, needs no attention. Typos and inactive people do.
    const taken = new Set([...existing.filter((c) => c.active).map((c) => c.address), ...rows.map((r) => parseAddress(r.address))]);
    const fresh = people.filter((p) => {
      const address = parseAddress(p.address);
      if (!address) return true;
      if (taken.has(address)) return false;
      taken.add(address);
      return true;
    });
    setSkipped(people.length - fresh.length);
    const kept = [...rows.filter((r) => r.address.trim() || r.name.trim()), ...fresh];
    setRows(kept.length > 0 ? kept.slice(0, MOST) : [blank]);
    setUnread([...unread, ...kept.slice(MOST).map((r) => `${r.name || r.address}: add them in a second round`)]);
    setPasting(false);
  };

  if (pasting) {
    return (
      <Dialog open={open} onClose={onClose} title="Paste a list">
        <form onSubmit={take} className="grid gap-5">
          <Field id="list" label="One person per line" hint="A name and a wallet address, in either order. Copying two columns from a spreadsheet works.">
            <textarea id="list" name="list" rows={8} className="field type-narrow py-3" placeholder={"Ada Lovelace, 0x…"} spellCheck={false} autoComplete="off" aria-describedby="list-note" />
          </Field>
          <div className="flex flex-wrap gap-3">
            <Button type="submit">Read the list</Button>
            <Button variant="secondary" onClick={() => setPasting(false)}>Back</Button>
          </div>
        </form>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onClose={onClose} title="Add contributors">
      <form onSubmit={submit} className="grid gap-5">
        {unread.length > 0 && (
          <div role="status" className="text-sm text-flame">
            <p>{plural(unread.length, "line was", "lines were")} left out:</p>
            <ul className="mt-1 list-disc pl-5">{unread.slice(0, 5).map((l, i) => <li key={i} className="break-all">{l}</li>)}</ul>
          </div>
        )}
        {skipped > 0 && <p role="status" className="text-sm text-ash">{plural(skipped, "person", "people")} skipped, already listed.</p>}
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
              {rows.length > 1 && <Button variant="quiet" className="-my-2 -ml-3 justify-self-start" aria-label={`Leave out ${row.name || `person ${i + 1}`}`} onClick={() => setRows((all) => all.filter((_, j) => j !== i))}>Leave out</Button>}
            </fieldset>
          );
        })}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={!ready || isBusy}>{filled.length > 1 ? `Add ${filled.length} contributors` : "Add contributor"}</Button>
          {rows.length < MOST && <Button variant="secondary" onClick={() => setRows((all) => [...all, blank])}>Another person</Button>}
          <Button variant="quiet" onClick={() => setPasting(true)}>Paste a list</Button>
        </div>
      </form>
    </Dialog>
  );
}
