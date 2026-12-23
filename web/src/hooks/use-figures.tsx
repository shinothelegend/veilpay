"use client";

import { useQuery } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Address } from "viem";
import { useReadContract } from "wagmi";
import { useGrantPermit, useZamaSDK } from "@zama-fhe/react-sdk";
import type { ZamaSDK } from "@zama-fhe/sdk";
import { ACL, aclAbi, CHAIN_ID, CUSDC } from "@/lib/config";
import { explainError } from "@/lib/errors";
import { isSet, useWorkspace, type Handle } from "./use-workspace";

/**
 * Decrypting figures.
 *
 * 1. `unlock` asks for one EIP-712 signature: a permit scoped to the contracts whose figures are on screen.
 *    A figure of any other contract stays sealed, because reading it would make the wallet ask by surprise.
 * 2. Each figure first asks the on-chain ACL whether this wallet may read it. Only then is it requested.
 * 3. Requests made in the same moment are joined, so a page of figures costs one relayer call.
 */
interface FiguresContext {
  /** True when everything on screen that this wallet may read is revealed. */
  open: boolean;
  covers: (contract: Address) => boolean;
  /** Announces a contract with readable figures on screen. Returns the undo. */
  want: (contract: Address) => () => void;
  isUnlocking: boolean;
  error: string | null;
  dismiss: () => void;
  unlock: () => Promise<boolean>;
  cover: () => void;
}

const Context = createContext<FiguresContext | null>(null);
/** The most contracts one permit can name. */
const PERMIT_SIZE = 10;
const NONE: ReadonlySet<Address> = new Set();

export function FiguresProvider({ children }: { children: ReactNode }) {
  const { account, vault, employers } = useWorkspace();
  // Remembering who unlocked covers everything again as soon as the wallet changes.
  const [opened, setOpened] = useState<{ by: Address; contracts: ReadonlySet<Address> } | null>(null);
  const [wanted, setWanted] = useState<Readonly<Record<string, number>>>({});
  const [error, setError] = useState<string | null>(null);
  const { mutateAsync: grantPermit, isPending } = useGrantPermit();

  const unlock = useCallback(async () => {
    if (!account) return false;
    setError(null);
    const before = opened?.by === account ? opened.contracts : NONE;
    const missing = [...new Set<Address>([CUSDC, ...(vault ? [vault.address] : []), ...(Object.keys(wanted) as Address[]), ...employers.toReversed()])].filter((c) => !before.has(c));
    // What is on screen comes first. Anyone can list a wallet as their contributor, so employers only fill what is left.
    const contracts = missing.slice(0, PERMIT_SIZE);
    try {
      if (contracts.length > 0) await grantPermit(contracts);
      setOpened({ by: account, contracts: new Set([...before, ...contracts]) });
      return true;
    } catch (e) {
      setError(explainError(e));
      return false;
    }
  }, [account, opened, wanted, vault, employers, grantPermit]);

  const cover = useCallback(() => setOpened(null), []);
  const dismiss = useCallback(() => setError(null), []);
  const want = useCallback((contract: Address) => {
    const add = (step: number) =>
      setWanted((all) => {
        const count = (all[contract] ?? 0) + step;
        const next = { ...all, [contract]: count };
        if (count <= 0) delete next[contract];
        return next;
      });
    add(1);
    return () => add(-1);
  }, []);
  const value = useMemo(() => {
    const contracts = account && opened?.by === account ? opened.contracts : NONE;
    return {
      open: contracts.size > 0 && (Object.keys(wanted) as Address[]).every((c) => contracts.has(c)),
      covers: (contract: Address) => contracts.has(contract),
      want, isUnlocking: isPending, error, dismiss, unlock, cover,
    };
  }, [account, opened, wanted, want, isPending, error, dismiss, unlock, cover]);
  return <Context value={value}>{children}</Context>;
}

export function useFigures(): FiguresContext {
  const value = useContext(Context);
  if (!value) throw new Error("useFigures needs FiguresProvider");
  return value;
}

/** Reads several values once, for an action and not for display. The permit must already cover the contract. */
export function useReadAmounts() {
  const sdk = useZamaSDK();
  return useCallback(async (handles: readonly Handle[], contract: Address): Promise<bigint[]> => {
    const values = await Promise.all(handles.map((handle) => (isSet(handle) ? requestFigure(sdk, handle, contract) : 0n)));
    return values.map((v) => (typeof v === "bigint" ? v : 0n));
  }, [sdk]);
}

/** `unknown`: the chain has not said yet which value this is. `empty`: it said there is none, which counts as zero. */
export type FigureState = "unknown" | "empty" | "denied" | "sealed" | "opening" | "open" | "failed";

export interface Figure {
  state: FigureState;
  value: bigint | boolean | undefined;
  retry: () => void;
}

/** One encrypted value, as far as the connected wallet may see it. */
export function useFigure(handle: Handle | undefined, contract: Address | undefined): Figure {
  const { account } = useWorkspace();
  const { covers, want } = useFigures();
  const open = Boolean(contract && covers(contract));
  const sdk = useZamaSDK();
  const allowed = useCanRead(handle, account);
  const wanted = allowed === true ? contract : undefined;
  useEffect(() => (wanted ? want(wanted) : undefined), [wanted, want]);

  const query = useQuery({
    queryKey: ["figure", account, contract, handle],
    queryFn: () => requestFigure(sdk, handle!, contract!),
    enabled: open && allowed === true && Boolean(contract),
    staleTime: Infinity,
    gcTime: 5 * 60_000,
    // The coprocessor finishes a few seconds after the block, so an early request fails and has to be repeated.
    retry: (failures, error) => failures < 8 && error.name !== "SigningRejectedError",
    retryDelay: (attempt) => Math.min(1_500 * 1.4 ** attempt, 6_000),
  });

  const retry = () => void query.refetch();
  if (handle === undefined) return { state: "unknown", value: undefined, retry };
  if (!isSet(handle)) return { state: "empty", value: undefined, retry };
  if (allowed === false) return { state: "denied", value: undefined, retry };
  if (!open) return { state: "sealed", value: undefined, retry };
  if (query.data !== undefined) return { state: "open", value: query.data, retry };
  if (query.isError) return { state: "failed", value: undefined, retry };
  return { state: "opening", value: undefined, retry };
}

/** Reads the FHEVM access control list. `undefined` while loading. */
export function useCanRead(handle: Handle | undefined, account: Address | undefined): boolean | undefined {
  const { data } = useReadContract({
    address: ACL,
    abi: aclAbi,
    chainId: CHAIN_ID,
    functionName: "persistAllowed",
    args: isSet(handle) && account ? [handle, account] : undefined,
    // Grants cannot be revoked, so a `true` never goes stale.
    query: { enabled: isSet(handle) && Boolean(account), staleTime: 60_000 },
  });
  return data;
}

type Waiting = { handle: Handle; contract: Address; resolve: (value: bigint | boolean) => void; reject: (error: unknown) => void };
const queues = new WeakMap<ZamaSDK, Waiting[]>();

function requestFigure(sdk: ZamaSDK, handle: Handle, contract: Address): Promise<bigint | boolean> {
  return new Promise((resolve, reject) => {
    const queue = queues.get(sdk);
    const entry = { handle, contract, resolve, reject };
    if (queue) return void queue.push(entry);
    queues.set(sdk, [entry]);
    setTimeout(() => {
      const batch = queues.get(sdk) ?? [];
      queues.delete(sdk);
      void settle(sdk, batch);
    }, 40);
  });
}

async function settle(sdk: ZamaSDK, batch: Waiting[]) {
  const deliver = (entry: Waiting, value: unknown) =>
    typeof value === "bigint" || typeof value === "boolean" ? entry.resolve(value) : entry.reject(new Error("No value returned"));
  try {
    const values = await sdk.decryption.decryptValues(batch.map((e) => ({ encryptedValue: e.handle, contractAddress: e.contract })));
    batch.forEach((entry) => deliver(entry, values[entry.handle]));
  } catch (error) {
    if (batch.length === 1) return batch[0]!.reject(error);
    // One value that is not ready must not hold back the others.
    for (const entry of batch) {
      try {
        const values = await sdk.decryption.decryptValues([{ encryptedValue: entry.handle, contractAddress: entry.contract }]);
        deliver(entry, values[entry.handle]);
      } catch (e) {
        entry.reject(e);
      }
    }
  }
}
