"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { ConnectScreen } from "@/components/connect";
import { OperationTray } from "@/components/operation-tray";
import { Shell } from "@/components/shell";
import { Button } from "@/components/ui/button";
import { Empty, Loading, LoadingOverview } from "@/components/ui/parts";
import { useWorkspace } from "@/hooks/use-workspace";
import { CreateOrganization } from "@/components/create-organization";
import { FACTORY } from "@/lib/config";

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  const { account, vault, vaults, isLoading, error, refetch } = useWorkspace();
  const pathname = usePathname();

  if (!FACTORY) {
    return (
      <main className="mx-auto max-w-2xl px-5 py-24">
        <Empty title="Setup required">No VEILPAY factory address is configured for this build. Set NEXT_PUBLIC_FACTORY_ADDRESS, or deploy the contracts as the README describes.</Empty>
      </main>
    );
  }
  if (!account) {
    return <ConnectScreen art="jar" tone="volt" title="Run payroll in private.">Connect the wallet that owns or manages your organization. New here? You create one next.</ConnectScreen>;
  }
  if (error && !vault) {
    return (
      <Shell>
        <Empty title="BNB testnet did not answer" action={<Button onClick={refetch}>Try again</Button>}>Your organization could not be loaded. Nothing is lost: everything is stored on chain.</Empty>
      </Shell>
    );
  }
  if (isLoading) return <Shell>{pathname === "/app" ? <LoadingOverview /> : <><span className="skeleton mt-1 mb-14 block h-12 w-64 max-w-full" /><Loading rows={5} /></>}</Shell>;
  if (vaults.length === 0 || !vault) return <><CreateOrganization /><OperationTray /></>;
  return <Shell>{children}</Shell>;
}
