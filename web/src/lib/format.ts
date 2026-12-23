import { formatUnits, getAddress, isAddress, parseUnits, type Address } from "viem";
import { DECIMALS } from "./config";

const UINT64_MAX = (1n << 64n) - 1n;

export function formatMoney(value: bigint): string {
  const [whole = "0", fraction = ""] = formatUnits(value, DECIMALS).split(".");
  const cents = fraction.length > 2 ? fraction : fraction.padEnd(2, "0");
  return `${BigInt(whole).toLocaleString("en-US")}.${cents}`;
}

/** Parses what a person types into base units. Returns null for anything that is not an exact, positive amount. */
export function parseMoney(input: string): bigint | null {
  const clean = input.replace(/[,\s]/g, "");
  if (!/^\d+(\.\d{1,6})?$/.test(clean)) return null;
  const value = parseUnits(clean, DECIMALS);
  return value > 0n && value <= UINT64_MAX ? value : null;
}

export function shortAddress(address: string): string {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

export function parseAddress(input: string): Address | null {
  const clean = input.trim();
  return isAddress(clean, { strict: false }) ? getAddress(clean) : null;
}

const dateTime = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

export function formatTime(seconds: number | bigint): string {
  return dateTime.format(new Date(Number(seconds) * 1000));
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}
