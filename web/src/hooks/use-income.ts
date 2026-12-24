"use client";

import { useMemo } from "react";
import type { Address } from "viem";
import { useReadContract, useReadContracts } from "wagmi";
import { incomeAbi } from "@/lib/abi";
import { CHAIN_ID, INCOME_PROOF } from "@/lib/config";
import type { Handle } from "./use-workspace";

export interface IncomeProof {
  id: number;
  contributor: Address;
  vault: Address;
  verifier: Address;
  createdAt: number;
  from: number;
  until: number;
  payrolls: number;
  minimum: Handle;
  holds: Handle;
}

const LISTED = 20;
const contract = { address: INCOME_PROOF ?? undefined, abi: incomeAbi, chainId: CHAIN_ID } as const;

export function useIncomeProof(id: number | null) {
  const query = useReadContract({ ...contract, functionName: "getProof", args: [BigInt(id ?? 0)], query: { enabled: Boolean(INCOME_PROOF) && id !== null, retry: 1 } });
  return { ...query, proof: query.data && id !== null ? ({ ...query.data, id } as IncomeProof) : null };
}

/** Proofs this wallet made and proofs made for it, newest first. */
export function useIncomeProofs(account: Address | undefined) {
  const enabled = Boolean(INCOME_PROOF && account);
  const ids = useReadContracts({
    allowFailure: false,
    contracts: [
      { ...contract, functionName: "proofsBy", args: [account!] },
      { ...contract, functionName: "proofsFor", args: [account!] },
    ],
    query: { enabled, refetchInterval: 15_000 },
  });
  const wanted = useMemo(() => {
    const newest = (list: readonly bigint[] = []) => list.map(Number).reverse().slice(0, LISTED);
    return [...newest(ids.data?.[0]), ...newest(ids.data?.[1])];
  }, [ids.data]);
  const details = useReadContracts({
    allowFailure: false,
    contracts: wanted.map((id) => ({ ...contract, functionName: "getProof", args: [BigInt(id)] }) as const),
    query: { enabled: enabled && wanted.length > 0 },
  });
  const proofs = useMemo(() => (details.data?.length === wanted.length ? wanted.map((id, i) => ({ ...details.data![i]!, id }) as IncomeProof) : []), [details.data, wanted]);
  return {
    made: proofs.filter((p) => p.contributor === account),
    received: proofs.filter((p) => p.verifier === account),
    isLoading: enabled && (ids.isPending || (wanted.length > 0 && details.isPending)),
    error: ids.error ?? details.error,
    refetch: () => { void ids.refetch(); void details.refetch(); },
  };
}
