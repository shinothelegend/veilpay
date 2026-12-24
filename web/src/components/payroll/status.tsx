"use client";

import type { Address } from "viem";
import { useFigure } from "@/hooks/use-figures";
import type { Batch } from "@/hooks/use-payroll";

export type Outcome = "awaiting" | "approved" | "over-budget" | "unfunded" | "paid" | "executed" | "nothing-paid" | "cancelled";

const COPY: Record<Outcome, { label: string; tone: string }> = {
  awaiting: { label: "Awaiting verification", tone: "text-ice" },
  approved: { label: "Budget approved", tone: "text-spark" },
  "over-budget": { label: "Over the limit", tone: "text-flame" },
  unfunded: { label: "Treasury too low", tone: "text-flame" },
  paid: { label: "Completed", tone: "text-bone" },
  executed: { label: "Executed", tone: "text-bone" },
  "nothing-paid": { label: "Closed, nothing paid", tone: "text-flame" },
  cancelled: { label: "Cancelled", tone: "text-ash" },
};

/** Status is public. Outcome needs the encrypted verdict, so it depends on what this wallet has revealed. */
export function useOutcome(vault: Address, batch: Batch) {
  const approved = useFigure(batch.verdict.approved, vault);
  const within = useFigure(batch.verdict.withinBudget, vault);
  const funded = useFigure(batch.verdict.funded, vault);
  const known = approved.state === "open" && within.state === "open" && funded.state === "open";

  let outcome: Outcome;
  if (batch.status === "cancelled") outcome = "cancelled";
  else if (batch.status === "executed") outcome = !known ? "executed" : approved.value ? "paid" : "nothing-paid";
  else if (!known) outcome = "awaiting";
  else if (approved.value) outcome = "approved";
  else outcome = within.value ? "unfunded" : "over-budget";

  return { outcome, state: approved.state, withinBudget: within.value, funded: funded.value, retry: () => [approved, within, funded].forEach((f) => f.retry()) };
}

export function BatchStatusLabel({ vault, batch }: { vault: Address; batch: Batch }) {
  const { outcome } = useOutcome(vault, batch);
  const { label, tone } = COPY[outcome];
  return <span className={`inline-flex items-center gap-2 font-medium ${tone}`}><span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-current" />{label}</span>;
}
