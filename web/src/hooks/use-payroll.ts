"use client";

import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { createPublicClient, decodeEventLog, http, isAddressEqual, numberToHex, type Address, type Hash, type Hex, type Log } from "viem";
import { bscTestnet } from "viem/chains";
import { useReadContract, useReadContracts } from "wagmi";
import { vaultAbi } from "@/lib/abi";
import { CHAIN_ID, LOGS_RPC_URL, RPC_URL } from "@/lib/config";
import { useStored } from "@/lib/storage";
import type { Handle } from "./use-workspace";

export type BatchStatus = "pending" | "executed" | "cancelled";
const STATUS: Record<number, BatchStatus> = { 1: "pending", 2: "executed", 3: "cancelled" };

export interface Batch {
  id: number;
  manager: Address;
  status: BatchStatus;
  size: number;
  cycle: number;
  submittedBlock: number;
  submittedAt: number;
  closedBy: Address;
  closedBlock: number;
  closedAt: number;
  total: Handle;
  verdict: { withinBudget: Handle; funded: Handle; approved: Handle };
}

export interface Payment {
  contributor: Address;
  amount: Handle;
  paid: Handle;
}

export interface Contributor {
  address: Address;
  active: boolean;
  addedAt: number;
}

const LISTED = 50;
export const RECENT = 5;

/** Newest first. Shows at most the last `limit` payrolls. Without `load`, only what another screen has already loaded. */
export function useBatches(vault: Address | undefined, count: number, limit = LISTED, load = true) {
  const ids = useMemo(() => Array.from({ length: Math.min(count, limit) }, (_, i) => count - 1 - i), [count, limit]);
  const query = useReadContracts({
    allowFailure: false,
    contracts: ids.map((id) => ({ address: vault, abi: vaultAbi, chainId: CHAIN_ID, functionName: "getBatch", args: [BigInt(id)] }) as const),
    query: { enabled: load && Boolean(vault) && ids.length > 0, refetchInterval: 15_000 },
  });
  const batches = useMemo(() => (query.data as RawBatch[] | undefined)?.map((raw, i) => toBatch(ids[i]!, raw)) ?? [], [query.data, ids]);
  return { ...query, batches };
}

export function useBatch(vault: Address | undefined, id: number | null) {
  const query = useReadContracts({
    allowFailure: false,
    contracts: [
      { address: vault, abi: vaultAbi, chainId: CHAIN_ID, functionName: "getBatch", args: [BigInt(id ?? 0)] },
      { address: vault, abi: vaultAbi, chainId: CHAIN_ID, functionName: "getPayments", args: [BigInt(id ?? 0)] },
    ],
    query: { enabled: Boolean(vault) && id !== null, refetchInterval: 10_000 },
  });
  const batch = query.data && id !== null ? toBatch(id, query.data[0]) : null;
  return { ...query, batch, payments: (query.data?.[1] ?? []) as readonly Payment[] };
}

/** The payroll as the list the reader came from already showed it, so its page can open at once. */
export function useListedBatch(vault: Address | undefined, count: number, id: number | null): Batch | null {
  const { batches: listed } = useBatches(vault, count, LISTED, false);
  const { batches: recent } = useBatches(vault, count, RECENT, false);
  return [...listed, ...recent].find((b) => b.id === id) ?? null;
}

type RawBatch = Omit<Batch, "id" | "status"> & { status: number };

function toBatch(id: number, raw: RawBatch): Batch {
  return { ...raw, id, status: STATUS[raw.status] ?? "pending" };
}

export function useRoster(vault: Address | undefined) {
  const query = useReadContract({ address: vault, abi: vaultAbi, chainId: CHAIN_ID, functionName: "roster", query: { enabled: Boolean(vault) } });
  const contributors = useMemo<Contributor[]>(() => {
    if (!query.data) return [];
    const [accounts, details] = query.data;
    return accounts.map((address, i) => ({ address, active: details[i]!.active, addedAt: Number(details[i]!.addedAt) }));
  }, [query.data]);
  return { ...query, contributors };
}

/** Executed payrolls that included `contributor`, across all their employers. Newest first. */
export function usePayslips(employers: readonly Address[], contributor: Address | undefined) {
  const enabled = Boolean(contributor) && employers.length > 0;
  const paid = useReadContracts({
    allowFailure: false,
    contracts: employers.map(
      (address) => ({ address, abi: vaultAbi, chainId: CHAIN_ID, functionName: "paidBatchesOf", args: [contributor!] }) as const,
    ),
    query: { enabled, refetchInterval: 15_000 },
  });
  const refs = useMemo(
    () => (paid.data ?? []).flatMap((ids, i) => ids.map((id) => ({ vault: employers[i]!, id: Number(id) }))),
    [paid.data, employers],
  );
  const details = useReadContracts({
    allowFailure: false,
    contracts: refs.flatMap(
      ({ vault, id }) =>
        [
          { address: vault, abi: vaultAbi, chainId: CHAIN_ID, functionName: "getBatch", args: [BigInt(id)] },
          { address: vault, abi: vaultAbi, chainId: CHAIN_ID, functionName: "getPayment", args: [BigInt(id), contributor!] },
        ] as const,
    ),
    query: { enabled: enabled && refs.length > 0 },
  });
  const payslips = useMemo(() => {
    const data = details.data as unknown[] | undefined;
    if (!data || data.length !== refs.length * 2) return [];
    return refs
      .map(({ vault, id }, i) => ({ vault, batch: toBatch(id, data[i * 2] as RawBatch), payment: data[i * 2 + 1] as Payment }))
      .sort((a, b) => b.batch.closedAt - a.batch.closedAt);
  }, [details.data, refs]);
  const refetch = () => { void paid.refetch(); void details.refetch(); };
  return { payslips, refetch, isLoading: enabled && (paid.isPending || (refs.length > 0 && details.isPending)), error: paid.error ?? details.error };
}

const receiptsClient = createPublicClient({ chain: bscTestnet, transport: http(RPC_URL) });
const logsClient = createPublicClient({ chain: bscTestnet, transport: http(LOGS_RPC_URL) });

/**
 * What a vault logged in one block. Public log servers forget a testnet block within hours, so the block's receipts
 * are read first, which BNB's own node keeps for weeks. The log server is only asked if that fails.
 */
async function logsIn(block: number, address: Address): Promise<Pick<Log, "data" | "topics" | "transactionHash">[]> {
  try {
    const receipts = await receiptsClient.request<{ Method: "eth_getBlockReceipts"; Parameters: [Hex]; ReturnType: { logs: Log[] }[] | null }>({ method: "eth_getBlockReceipts", params: [numberToHex(block)] });
    if (!receipts?.length) throw new Error("This node does not have the block's receipts.");
    return receipts.flatMap((receipt) => receipt.logs).filter((log) => isAddressEqual(log.address, address));
  } catch {
    return logsClient.getLogs({ address, fromBlock: BigInt(block), toBlock: BigInt(block) });
  }
}

/**
 * Finds the transactions behind a payroll.
 * The contract stores the block of each state change, so one narrow query replaces an indexer.
 */
export function useBatchTransactions(vault: Address | undefined, batch: Batch | null) {
  return useQuery({
    queryKey: ["batch-transactions", vault, batch?.id, batch?.closedBlock],
    enabled: Boolean(vault && batch),
    staleTime: Infinity,
    queryFn: async () => {
      const find = async (block: number, names: string[]): Promise<Hash | null> => {
        if (!block) return null;
        const logs = await logsIn(block, vault!);
        for (const log of logs) {
          try {
            const event = decodeEventLog({ abi: vaultAbi, data: log.data, topics: log.topics });
            if (names.includes(event.eventName) && "batchId" in event.args && Number(event.args.batchId) === batch!.id) return log.transactionHash;
          } catch {
            // FHEVM library events share the address but not this ABI.
          }
        }
        return null;
      };
      const [submitted, closed] = await Promise.all([
        find(batch!.submittedBlock, ["BatchSubmitted"]),
        find(batch!.closedBlock, ["BatchExecuted", "BatchCancelled"]),
      ]);
      return { submitted, closed };
    },
  });
}

/** Names stay in this browser. On chain, a contributor is only an address. */
export function useAddressBook() {
  const [names, setNames] = useStored<Record<string, string>>("veilpay.names", {});
  return {
    names,
    nameOf: (address: string) => names[address.toLowerCase()] ?? null,
    setName: (address: string, name: string) => {
      const next = { ...names };
      if (name.trim()) next[address.toLowerCase()] = name.trim();
      else delete next[address.toLowerCase()];
      setNames(next);
    },
    setMany: (entries: [string, string][]) =>
      setNames({ ...names, ...Object.fromEntries(entries.filter(([, n]) => n.trim()).map(([a, n]) => [a.toLowerCase(), n.trim()])) }),
    replaceAll: setNames,
  };
}
