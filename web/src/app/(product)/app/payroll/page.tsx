"use client";

import { BatchList } from "@/components/payroll/batch-list";
import { ButtonLink } from "@/components/ui/button";
import { Empty, Loading, Notice, PageHeader } from "@/components/ui/parts";
import { useBatches } from "@/hooks/use-payroll";
import { useVault } from "@/hooks/use-workspace";

export default function PayrollPage() {
  const vault = useVault();
  const { batches, isPending, isError } = useBatches(vault.address, vault.batchCount);
  return (
    <>
      <PageHeader title="Payroll" action={vault.batchCount > 0 && <ButtonLink href="/app/payroll/new">New payroll</ButtonLink>}>
        Each payroll pays up to 16 people in one transaction. Either everyone is paid, or no one is.
      </PageHeader>
      {vault.batchCount === 0 ? (
        <Empty art="empty" title="No payrolls yet" action={<ButtonLink href="/app/payroll/new">New payroll</ButtonLink>}>Choose who to pay and enter the amounts. They are encrypted before they leave your browser.</Empty>
      ) : isError && batches.length === 0 ? (
        <Notice tone="flame">BNB testnet did not answer. The list reloads by itself in a few seconds.</Notice>
      ) : isPending ? <Loading rows={5} /> : <BatchList vault={vault.address} batches={batches} />}
      {vault.batchCount > 50 && <p className="mt-4 text-sm text-ash">Showing the last 50 of {vault.batchCount}.</p>}
    </>
  );
}
