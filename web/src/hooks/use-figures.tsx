"use client";

import { useQueries, useQuery } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import type { Address } from "viem";
import { useReadContract, useReadContracts } from "wagmi";
import { useGrantPermit, useZamaSDK } from "@zama-fhe/react-sdk";
import type { ZamaSDK } from "@zama-fhe/sdk";
import { ACL, aclAbi, CHAIN_ID, CUSDC } from "@/lib/config";
import { explainError } from "@/lib/errors";
import { useStored } from "@/lib/storage";
import { isSet, useWorkspace, type Handle } from "./use-workspace";

/**
 * Decrypting figures.
 *
 * 1. `unlock` asks for one EIP-712 signature: a permit scoped to the contracts whose figures are on screen.
 *    A figure of any other contract stays sealed, because reading it would make the wallet ask by surprise.
 * 2. Each figure first asks the on-chain ACL whether this wallet may read it. Only then is it requested.
 * 3. Requests made in the same moment are joined, so a page of figures costs a few relayer calls and not dozens.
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
  useCoverWhenIdle(opened !== null, cover);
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

/** Minutes without a touch, a key or a movement until figures cover themselves. Zero means never. */
export function useIdleMinutes() {
  return useStored<number>("veilpay.cover-after", 5);
}

function useCoverWhenIdle(open: boolean, cover: () => void) {
  const [minutes] = useIdleMinutes();
  useEffect(() => {
    if (!open || !(minutes > 0)) return;
    let last = Date.now();
    const check = () => { if (Date.now() - last >= minutes * 60_000) cover(); };
    // A computer that slept, or a hidden tab with slow timers, is checked before the first movement counts.
    const active = () => { check(); last = Date.now(); };
    const signs = ["pointermove", "pointerdown", "keydown", "wheel", "touchmove"] as const;
    signs.forEach((sign) => window.addEventListener(sign, active, { passive: true }));
    document.addEventListener("visibilitychange", check);
    const timer = setInterval(check, 5_000);
    return () => {
      signs.forEach((sign) => window.removeEventListener(sign, active));
      document.removeEventListener("visibilitychange", check);
      clearInterval(timer);
    };
  }, [open, minutes, cover]);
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

  const query = useQuery({ ...figureQuery(sdk, account, handle, contract), enabled: open && allowed === true && Boolean(contract) });

  useCountWhenSlow(query.isFetching && query.data === undefined);

  const retry = () => void query.refetch();
  if (handle === undefined) return { state: "unknown", value: undefined, retry };
  if (!isSet(handle)) return { state: "empty", value: undefined, retry };
  if (allowed === false) return { state: "denied", value: undefined, retry };
  if (!open) return { state: "sealed", value: undefined, retry };
  if (query.data !== undefined) return { state: "open", value: query.data, retry };
  if (query.isError) return { state: "failed", value: undefined, retry };
  return { state: "opening", value: undefined, retry };
}

const figureQuery = (sdk: ZamaSDK, account: Address | undefined, handle: Handle | undefined, contract: Address | undefined) => ({
  queryKey: ["figure", account, contract, handle],
  queryFn: () => requestFigure(sdk, handle!, contract!),
  staleTime: Infinity,
  gcTime: 5 * 60_000,
  // The coprocessor finishes a few seconds after the block, so an early request fails and has to be repeated.
  retry: (failures: number, error: Error) => failures < 8 && error.name !== "SigningRejectedError",
  // After the quick retries, a value that is still being computed is asked for again until it arrives.
  refetchInterval: (query: { state: { status: string; error: Error | null } }) =>
    query.state.status === "error" && !["SigningRejectedError", "NotEntitledError"].includes(query.state.error?.name ?? "") ? 30_000 : false as const,
  retryDelay: (attempt: number) => Math.min(1_500 * 1.4 ** attempt, 6_000),
});

/** Several figures at once, for a chart or a sum. It shares its answers with `useFigure`. Null is a value that is not open. */
export function useFigureList(refs: readonly { handle: Handle; contract: Address }[]): (bigint | boolean | null)[] {
  const { account } = useWorkspace();
  const { covers } = useFigures();
  const sdk = useZamaSDK();
  const { data: allowed } = useReadContracts({
    allowFailure: false,
    contracts: refs.map(({ handle }) => ({ address: ACL, abi: aclAbi, chainId: CHAIN_ID, functionName: "persistAllowed", args: [handle, account!] }) as const),
    query: { enabled: Boolean(account) && refs.length > 0, staleTime: 60_000 },
  });
  const answers = useQueries({
    queries: refs.map(({ handle, contract }, i) => ({ ...figureQuery(sdk, account, handle, contract), enabled: isSet(handle) && covers(contract) && allowed?.[i] === true })),
  });
  // Covered means covered, also for what is still in the cache.
  return refs.map(({ handle, contract }, i) => (!isSet(handle) ? 0n : covers(contract) ? answers[i]?.data ?? null : null));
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
/** Zama's network answers a long request more slowly than a few short ones side by side. What is higher on the page goes first. */
const REQUEST_SIZE = 8;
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
      // A request is answered when its slowest value is ready, so what someone typed in never waits for a calculation.
      for (const part of [batch.filter((e) => !isComputed(e.handle)), batch.filter((e) => isComputed(e.handle))]) {
        for (let i = 0; i < part.length; i += REQUEST_SIZE) void settle(sdk, part.slice(i, i + REQUEST_SIZE));
      }
    }, 40);
  });
}

/** Byte 21 of an FHEVM handle is the position in its input proof, or 0xff for a value the coprocessor calculates. */
export const isComputed = (handle: Handle) => handle.slice(44, 46).toLowerCase() === "ff";

/** Figures that have been awaited long enough, retries included, to tell the user why. */
const SLOW_AFTER = 20_000;
let slow = 0;
const slowListeners = new Set<() => void>();
const countSlow = (step: number) => { slow += step; slowListeners.forEach((listener) => listener()); };
const watchSlow = (listener: () => void) => { slowListeners.add(listener); return () => void slowListeners.delete(listener); };

/** True while Zama's network takes unusually long to answer. */
export const useSlowNetwork = () => useSyncExternalStore(watchSlow, () => slow > 0, () => false);

function useCountWhenSlow(waiting: boolean) {
  useEffect(() => {
    if (!waiting) return;
    let late = false;
    const timer = setTimeout(() => { late = true; countSlow(1); }, SLOW_AFTER);
    return () => { clearTimeout(timer); if (late) countSlow(-1); };
  }, [waiting]);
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
    await Promise.all(batch.map(async (entry) => {
      try {
        const values = await sdk.decryption.decryptValues([{ encryptedValue: entry.handle, contractAddress: entry.contract }]);
        deliver(entry, values[entry.handle]);
      } catch (e) {
        entry.reject(e);
      }
    }));
  }
}
