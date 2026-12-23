import type { Address } from "viem";
import { parseAddress, parseMoney } from "./format";

/** Lists pasted from a spreadsheet or a chat. Everything here runs in the browser and is never stored or sent. */
const ADDRESS = /0x[0-9a-fA-F]{40}(?![0-9a-zA-Z])/;
const lines = (text: string) => text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
/** Column titles. A name without an address or an amount is not one, and gets reported. */
const isHeader = (line: string) => !/\d/.test(line) && /\b(name|wallet|address|amount|salary|pay|payment)\b/i.test(line);
const bare = (text: string) => text.replace(/^[\s,;"']+|[\s,;"']+$/g, "");

export interface ListedPerson { name: string; address: string }

/** One person per line, name and address in either order. */
export function readPeople(text: string): { people: ListedPerson[]; unread: string[] } {
  const people: ListedPerson[] = [];
  const unread: string[] = [];
  for (const [i, line] of lines(text).entries()) {
    if (i === 0 && isHeader(line)) continue;
    const found = ADDRESS.exec(line)?.[0];
    if (found) people.push({ address: found, name: bare(line.replace(found, " ")).slice(0, 60) });
    else unread.push(line);
  }
  return { people, unread };
}

/** One payment per line: a name or an address, then the amount. A line that is unclear in any way is returned, never guessed. */
export function readAmounts(text: string, people: readonly { address: Address; name: string | null }[]): { amounts: Record<Address, string>; unread: { line: string; why: string }[] } {
  const amounts: Record<Address, string> = {};
  const unread: { line: string; why: string }[] = [];
  for (const [i, line] of lines(text).entries()) {
    if (i === 0 && isHeader(line)) continue;
    const refuse = (why: string) => unread.push({ line, why });
    const written = ADDRESS.exec(line)?.[0];
    const rest = written ? line.replace(written, " ") : line;
    const tail = /(?:^|[\t;,\s"'])(\d[\d,.]*)["']?$/.exec(rest);
    if (!tail) { refuse("no amount"); continue; }
    if (parseMoney(tail[1]!) === null) { refuse("unclear amount"); continue; }
    const name = bare(rest.slice(0, tail.index)).toLowerCase();
    const address = written ? parseAddress(written) : null;
    if (written && !address) { refuse("mistyped address"); continue; }
    const matches = people.filter((p) => (address ? p.address === address : p.name?.toLowerCase() === name));
    if (matches.length === 0) refuse("not an active contributor");
    else if (matches.length > 1) refuse("several people have this name");
    else if (amounts[matches[0]!.address] !== undefined) refuse("listed twice");
    else amounts[matches[0]!.address] = tail[1]!;
  }
  return { amounts, unread };
}

/** Quotes every cell, and defuses the ones a spreadsheet would run as a formula. */
export function toCsv(rows: readonly (readonly string[])[]): string {
  const cell = (text: string) => `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`;
  return `\uFEFF${rows.map((row) => row.map(cell).join(",")).join("\r\n")}\r\n`;
}

export function saveFile(name: string, type: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}
