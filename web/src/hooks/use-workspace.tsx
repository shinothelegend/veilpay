"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { Address } from "viem";
import { useConnection, useReadContract, useReadContracts } from "wagmi";
import { factoryAbi, vaultAbi } from "@/lib/abi";
import { CHAIN_ID, CUSDC, cusdcAbi, FACTORY, ZERO_HANDLE } from "@/lib/config";
import { useStored } from "@/lib/storage";

export type Role = "owner" | "manager" | "former";
export type Handle = `0x${string}`;

export interface Vault {
  address: Address;
  owner: Address;
  pendingOwner: Address;
  role: Role;
  cycle: number;
  batchCount: number;
  limit: Handle;
  spent: Handle;
  treasury: Handle;
}

interface WorkspaceContext {
  account: Address | undefined;
  wrongChain: boolean;
  /** Vaults where this wallet has, or once had, a workspace role. */
  vaults: readonly Address[];
  /** The ones this wallet owns. In the others, someone else can read what is submitted. */
  owned: readonly Address[];
  /** Vaults that list this wallet as a contributor. */
  employers: readonly Address[];
  vault: Vault | null;
  isLoading: boolean;
  error: Error | null;
  select: (vault: Address) => void;
  refetch: () => void;
}

const Context = createContext<WorkspaceContext | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { address: account, chainId } = useConnection();
  const enabled = Boolean(account && FACTORY);
  const factory = { address: FACTORY ?? undefined, abi: factoryAbi, chainId: CHAIN_ID } as const;

  const workspaces = useReadContract({ ...factory, functionName: "workspacesOf", args: account && [account], query: { enabled } });
  const employers = useReadContract({ ...factory, functionName: "employersOf", args: account && [account], query: { enabled } });

  const [selected, select] = useStored<Address | null>(`veilpay.workspace.${account ?? "none"}`, null);
  const vaults = useMemo(() => workspaces.data ?? [], [workspaces.data]);
  const owners = useReadContracts({
    allowFailure: false,
    contracts: vaults.map((address) => ({ address, abi: vaultAbi, chainId: CHAIN_ID, functionName: "owner" }) as const),
    query: { enabled: vaults.length > 0 },
  });
  const owned = useMemo(() => vaults.filter((_, i) => owners.data?.[i] === account), [vaults, owners.data, account]);
  // Anyone can add a wallet as a manager of their own organization, and would read what it submits there. So an
  // organization that this wallet did not choose or create must never become the open one by appearing in the list.
  const chosen = vaults.find((v) => v === selected);
  const current = chosen ?? (owners.data ? (owned.at(-1) ?? vaults[0]) : undefined);

  const contract = { address: current, abi: vaultAbi, chainId: CHAIN_ID } as const;
  const state = useReadContracts({
    allowFailure: false,
    contracts: [
      { ...contract, functionName: "owner" },
      { ...contract, functionName: "pendingOwner" },
      { ...contract, functionName: "isManager", args: [account ?? "0x0000000000000000000000000000000000000000"] },
      { ...contract, functionName: "budgetCycle" },
      { ...contract, functionName: "batchCount" },
      { ...contract, functionName: "encryptedLimit" },
      { ...contract, functionName: "encryptedSpent" },
      { address: CUSDC, abi: cusdcAbi, chainId: CHAIN_ID, functionName: "confidentialBalanceOf", args: [current ?? CUSDC] },
    ],
    query: { enabled: Boolean(current && account), refetchInterval: 15_000 },
  });

  const vault = useMemo<Vault | null>(() => {
    if (!current || !state.data || !account) return null;
    const [owner, pendingOwner, isManager, cycle, batchCount, limit, spent, treasury] = state.data;
    return {
      address: current,
      owner,
      pendingOwner,
      role: owner === account ? "owner" : isManager ? "manager" : "former",
      cycle: Number(cycle),
      batchCount: Number(batchCount),
      limit,
      spent,
      treasury,
    };
  }, [current, state.data, account]);

  const value: WorkspaceContext = {
    account,
    wrongChain: Boolean(account) && chainId !== CHAIN_ID,
    vaults,
    owned,
    employers: employers.data ?? [],
    vault,
    isLoading: enabled && (workspaces.isPending || employers.isPending || (vaults.length > 0 && !chosen && owners.isPending) || (Boolean(current) && state.isPending)),
    error: workspaces.error ?? employers.error ?? (chosen ? null : owners.error) ?? state.error,
    select,
    refetch: () => {
      void workspaces.refetch();
      void employers.refetch();
      void owners.refetch();
      void state.refetch();
    },
  };
  return <Context value={value}>{children}</Context>;
}

export function useWorkspace(): WorkspaceContext {
  const value = useContext(Context);
  if (!value) throw new Error("useWorkspace needs WorkspaceProvider");
  return value;
}

/** For pages that only render once a workspace is loaded. */
export function useVault(): Vault {
  const { vault } = useWorkspace();
  if (!vault) throw new Error("useVault needs a loaded workspace");
  return vault;
}

export const isSet = (handle: Handle | undefined): handle is Handle => Boolean(handle) && handle !== ZERO_HANDLE;
