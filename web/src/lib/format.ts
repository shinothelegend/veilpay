import { formatUnits, getAddress, isAddress, parseUnits, type Address } from "viem";
import { DECIMALS } from "./config";

const UINT64_MAX = (1n << 64n) - 1n;

export function formatMoney(value: bigint): string {
  const [whole = "0", fraction = ""] = formatUnits(value, DECIMALS).split(".");
  const cents = fraction.length > 2 ? fraction : fraction.padEnd(2, "0");
  return `${BigInt(whole).toLocaleString("en-US")}.${cents}`;
}

/**
 * Parses what a person types into base units. Returns null for anything that is not an exact, positive amount.
 * A comma only counts as a thousands separator, in the right place: "100,50" is refused, never read as 10050.
 */
export function parseMoney(input: string): bigint | null {
  const typed = input.trim();
  if (!/^(\d+|\d{1,3}(,\d{3})+|\d{1,3}( \d{3})+)(\.\d{1,6})?$/.test(typed)) return null;
  const clean = typed.replace(/[, ]/g, "");
  const value = parseUnits(clean, DECIMALS);
  return value > 0n && value <= UINT64_MAX ? value : null;
}

export function shortAddress(address: string): string {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

/** Mixed-case addresses carry a checksum. A wrong one means a typo, and a payment to it would be lost. */
export function parseAddress(input: string): Address | null {
  const clean = input.trim();
  return isAddress(clean) ? getAddress(clean) : null;
}
export const BAD_ADDRESS = "This is not a valid wallet address. Check it for typos.";

const dateTime = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

export function formatTime(seconds: number | bigint): string {
  return dateTime.format(new Date(Number(seconds) * 1000));
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}
