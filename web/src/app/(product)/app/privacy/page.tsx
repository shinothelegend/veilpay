"use client";

import { useCallback, useState } from "react";
import { Perspectives } from "@/components/perspectives";
import { ExternalLink } from "@/components/ui/button";
import { Loading, PageHeader } from "@/components/ui/parts";
import { useAddressBook, useBatch } from "@/hooks/use-payroll";
import { useVault } from "@/hooks/use-workspace";
import { ACL, addressUrl } from "@/lib/config";
import { formatTime, plural, shortAddress } from "@/lib/format";

export default function PrivacyPage() {
  const vault = useVault();
  const { names } = useAddressBook();
  const [picked, setPicked] = useState<number | null>(null);
  const id = vault.batchCount === 0 ? null : Math.min(picked ?? vault.batchCount - 1, vault.batchCount - 1);
  const { batch, payments, isPending } = useBatch(vault.address, id);
  const nameOf = useCallback((address: string) => names[address.toLowerCase()] ?? shortAddress(address), [names]);

  return (
    <>
      <PageHeader
        title="Privacy Center"
        action={vault.batchCount > 1 && (
          <label className="grid gap-1.5 text-sm text-ash">
            Payroll
            <select className="field min-w-44 text-base text-bone" value={id ?? 0} onChange={(e) => setPicked(Number(e.target.value))}>
              {Array.from({ length: Math.min(vault.batchCount, 50) }, (_, i) => vault.batchCount - 1 - i).map((n) => <option key={n} value={n}>Payroll {n + 1}</option>)}
            </select>
          </label>
        )}
      >
        Look at your own data the way others do. Each row is a live answer from the <ExternalLink href={addressUrl(ACL)}>access control list</ExternalLink> on BNB testnet.
      </PageHeader>

      {id !== null && isPending ? <Loading rows={7} /> : <Perspectives vault={vault} batch={batch} payments={payments} nameOf={nameOf} />}

      <section aria-labelledby="always-public" className="mt-16 grid gap-x-16 gap-y-8 lg:grid-cols-2">
        <div>
          <h2 id="always-public" className="type-title text-2xl">What everyone can see</h2>
          <p className="mt-2 text-ash">Encryption hides amounts. It does not hide who takes part or when.</p>
          <dl className="mt-6 border-t border-line text-[0.9375rem]">
            <Public label="Your organization's contract" value={shortAddress(vault.address)} />
            <Public label="Owner's wallet" value={shortAddress(vault.owner)} />
            <Public label="Payrolls so far" value={String(vault.batchCount)} />
            <Public label="Current budget cycle" value={String(vault.cycle)} />
            {batch && (
              <>
                <Public label={`Payroll ${batch.id + 1} recipients`} value={payments.map((p) => shortAddress(p.contributor)).join(", ")} />
                <Public label="Submitted" value={formatTime(batch.submittedAt)} />
                <Public label="Status" value={{ pending: "Pending", executed: `Executed for ${plural(batch.size, "person", "people")}`, cancelled: "Cancelled" }[batch.status]} />
              </>
            )}
          </dl>
        </div>
        <div>
          <h2 className="type-title text-2xl">Good to know</h2>
          <ul className="mt-6 grid gap-5 border-t border-line pt-5 text-ash">
            <li><strong className="block text-bone">Access cannot be taken back.</strong> Someone who could read a figure once can always read that figure. Removing a manager only affects new payrolls.</li>
            <li><strong className="block text-bone">A yes or no is information too.</strong> A manager who submits many payrolls can narrow down the limit from the answers. Choose managers you trust with that.</li>
            <li><strong className="block text-bone">Going in and out of cUSDC is public.</strong> The amount is visible when USDC is shielded or unshielded.</li>
            <li><strong className="block text-bone">You rely on Zama&apos;s network.</strong> Its operators run the encrypted computation and release decryptions according to the access list.</li>
          </ul>
        </div>
      </section>
    </>
  );
}

function Public({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] gap-6 border-b border-line py-3">
      <dt className="text-ash">{label}</dt>
      <dd className="type-narrow text-right break-words">{value}</dd>
    </div>
  );
}
