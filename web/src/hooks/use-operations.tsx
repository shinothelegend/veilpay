"use client";

import { useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Abi, Address, ContractFunctionArgs, ContractFunctionName, Hash, TransactionReceipt } from "viem";
import { useConfig, useConnection, useSwitchChain } from "wagmi";
import { getTransactionReceipt, simulateContract, waitForTransactionReceipt, writeContract } from "wagmi/actions";
import { useEncrypt } from "@zama-fhe/react-sdk";
import { CHAIN_ID } from "@/lib/config";
import { explainError } from "@/lib/errors";
import { readStored, writeStored } from "@/lib/storage";

/** Every phase is entered when the thing it names really starts, and left when it really ends. */
export type Phase = "preparing" | "encrypting" | "signing" | "executing" | "confirming" | "done" | "failed";

export interface Operation {
  id: number;
  title: string;
  phase: Phase;
  /** What is happening right now, e.g. "Approve USDC". */
  detail: string;
  transactions: { label: string; hash: Hash; confirmed: boolean }[];
  error: string | null;
  /** Where to look at the result, once there is one. */
  link: { href: string; label: string } | null;
}

export interface LoggedTransaction {
  hash: Hash;
  label: string;
  vault: Address | null;
  batchId: number | null;
  /** Unix seconds. */
  time: number;
  status: "confirmed" | "reverted" | "pending";
}

type Write = <const TAbi extends Abi, TName extends ContractFunctionName<TAbi, "nonpayable" | "payable">>(
  label: string,
  call: { address: Address; abi: TAbi; functionName: TName; args: ContractFunctionArgs<TAbi, "nonpayable" | "payable", TName> },
) => Promise<TransactionReceipt>;

export interface Steps {
  encrypt: (label: string, contract: Address, amounts: bigint[]) => Promise<{ handles: `0x${string}`[]; proof: `0x${string}` }>;
  send: Write;
  detail: (text: string) => void;
  link: (href: string, label: string) => void;
  /** For steps the Zama SDK sends itself: names the phase, and records a transaction once it is mined. */
  report: (phase: Phase, detail: string, mined?: { label: string; hash: Hash }) => void;
}

interface RunOptions {
  vault?: Address;
  batchId?: number;
}

/** The wallet replaced a transaction with an empty one, so the step never happened. */
class TransactionCancelledError extends Error {
  name = "TransactionCancelledError";
}

interface OperationsContext {
  current: Operation | null;
  isBusy: boolean;
  run: <T>(title: string, work: (steps: Steps) => Promise<T>, options?: RunOptions) => Promise<T | undefined>;
  dismiss: () => void;
}

const Context = createContext<OperationsContext | null>(null);
export const logKey = (account: string | undefined) => `veilpay.transactions.${account ?? "none"}`;

function record(account: Address, entry: LoggedTransaction) {
  const log = readStored<LoggedTransaction[]>(logKey(account), []);
  const known = log.some((e) => e.hash === entry.hash);
  writeStored(logKey(account), known ? log.map((e) => (e.hash === entry.hash ? entry : e)) : [entry, ...log].slice(0, 200));
}

function forget(account: Address, hash: Hash) {
  writeStored(logKey(account), readStored<LoggedTransaction[]>(logKey(account), []).filter((e) => e.hash !== hash));
}

export function OperationsProvider({ children }: { children: ReactNode }) {
  const config = useConfig();
  const queryClient = useQueryClient();
  const { address: account, chainId } = useConnection();
  const { mutateAsync: switchChain } = useSwitchChain();
  const { mutateAsync: encryptValues } = useEncrypt();
  const [current, setCurrent] = useState<Operation | null>(null);
  const counter = useRef(0);
  const busy = useRef(false);

  const run = useCallback(
    async <T,>(title: string, work: (steps: Steps) => Promise<T>, options: RunOptions = {}) => {
      if (busy.current || !account) return undefined;
      busy.current = true;
      const id = ++counter.current;
      const patch = (change: Partial<Operation> | ((op: Operation) => Partial<Operation>)) =>
        setCurrent((op) => (op?.id === id ? { ...op, ...(typeof change === "function" ? change(op) : change) } : op));
      setCurrent({ id, title, phase: "preparing", detail: "Preparing", transactions: [], error: null, link: null });

      const steps: Steps = {
        detail: (detail) => patch({ detail }),
        link: (href, label) => patch({ link: { href, label } }),
        report: (phase, detail, mined) => {
          patch((op) => ({ phase, detail, transactions: mined ? [...op.transactions, { ...mined, confirmed: true }] : op.transactions }));
          if (mined) record(account, { ...mined, vault: options.vault ?? null, batchId: options.batchId ?? null, time: Math.floor(Date.now() / 1000), status: "confirmed" });
        },
        encrypt: async (label, contractAddress, amounts) => {
          patch({ phase: "encrypting", detail: label });
          const result = await encryptValues({
            values: amounts.map((value) => ({ value, type: "euint64" as const })),
            contractAddress,
            userAddress: account,
          });
          return { handles: [...result.encryptedValues], proof: result.inputProof };
        },
        send: async (label, call) => {
          patch({ phase: "preparing", detail: label });
          // Simulating first turns a revert into a readable reason, before the user signs or pays anything.
          const { request } = await simulateContract(config, { ...call, account, chainId: CHAIN_ID } as Parameters<typeof simulateContract>[1]);
          patch({ phase: "signing" });
          // The simulated request carries only the called function's ABI. The full one can also name a revert.
          const hash = await writeContract(config, { ...request, abi: call.abi } as Parameters<typeof writeContract>[1]);
          const entry = { hash, label, vault: options.vault ?? null, batchId: options.batchId ?? null, time: Math.floor(Date.now() / 1000) };
          record(account, { ...entry, status: "pending" });
          patch((op) => ({ phase: "executing", transactions: [...op.transactions, { label, hash, confirmed: false }] }));
          let cancelled = false;
          const receipt = await waitForTransactionReceipt(config, { hash, chainId: CHAIN_ID, onReplaced: ({ reason }) => { cancelled = reason !== "repriced"; } });
          const mined = receipt.transactionHash;
          if (mined !== hash) {
            // Sped up or cancelled in the wallet. The first hash will never be mined.
            forget(account, hash);
            patch((op) => ({ transactions: op.transactions.map((t) => (t.hash === hash ? { ...t, hash: mined } : t)) }));
            if (cancelled) {
              patch((op) => ({ transactions: op.transactions.filter((t) => t.hash !== mined) }));
              throw new TransactionCancelledError("You cancelled this transaction in your wallet. Nothing was changed.");
            }
          }
          record(account, { ...entry, hash: mined, status: receipt.status === "success" ? "confirmed" : "reverted" });
          if (receipt.status !== "success") throw new Error("The transaction was mined but reverted. Nothing was changed.");
          // Mined. Two more blocks, so a short reorganization cannot undo what the next step builds on.
          patch({ phase: "confirming" });
          await waitForTransactionReceipt(config, { hash: mined, chainId: CHAIN_ID, confirmations: 3 });
          patch((op) => ({ transactions: op.transactions.map((t) => (t.hash === mined ? { ...t, confirmed: true } : t)) }));
          return receipt;
        },
      };

      try {
        if (chainId !== CHAIN_ID) {
          patch({ detail: "Switch your wallet to BNB testnet" });
          await switchChain({ chainId: CHAIN_ID });
        }
        const result = await work(steps);
        await queryClient.invalidateQueries({ predicate: (query) => query.queryKey[0] !== "figure" });
        patch({ phase: "done", detail: "Confirmed on BNB testnet" });
        return result;
      } catch (error) {
        patch({ phase: "failed", error: explainError(error) });
        void queryClient.invalidateQueries({ predicate: (query) => query.queryKey[0] !== "figure" });
        return undefined;
      } finally {
        busy.current = false;
      }
    },
    [account, chainId, config, encryptValues, queryClient, switchChain],
  );

  // A closed tab leaves its last transaction logged as pending. Ask the chain how it ended.
  useEffect(() => {
    if (!account) return;
    const open = readStored<LoggedTransaction[]>(logKey(account), []).filter((e) => e.status === "pending");
    for (const entry of open.slice(0, 10)) {
      getTransactionReceipt(config, { hash: entry.hash, chainId: CHAIN_ID })
        .then((receipt) => record(account, { ...entry, status: receipt.status === "success" ? "confirmed" : "reverted" }))
        .catch(() => undefined); // Not mined, or no longer known. It stays marked as not confirmed.
    }
  }, [account, config]);

  const isBusy = Boolean(current && current.phase !== "done" && current.phase !== "failed");
  // Leaving in the middle drops the remaining steps, so the browser asks first.
  useEffect(() => {
    if (!isBusy) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isBusy]);

  const dismiss = useCallback(() => setCurrent(null), []);
  const value = useMemo<OperationsContext>(
    () => ({
      current,
      isBusy,
      run,
      dismiss,
    }),
    [current, isBusy, run, dismiss],
  );
  return <Context value={value}>{children}</Context>;
}

export function useOperations(): OperationsContext {
  const value = useContext(Context);
  if (!value) throw new Error("useOperations needs OperationsProvider");
  return value;
}
