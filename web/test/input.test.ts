import assert from "node:assert/strict";
import { test } from "node:test";
import { formatMoney, parseAddress, parseMoney } from "../src/lib/format";
import { readAmounts, readPeople, toCsv } from "../src/lib/import";

const ADA = "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045";
const BO = "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed";
const people = [{ address: ADA, name: "Ada Lovelace" }, { address: BO, name: "Bo" }] as const;

test("amounts are exact or refused", () => {
  assert.equal(parseMoney("1500"), 1_500_000_000n);
  assert.equal(parseMoney(" 1,500.25 "), 1_500_250_000n);
  assert.equal(parseMoney("1 500"), 1_500_000_000n);
  assert.equal(parseMoney("0.000001"), 1n);
  // A decimal comma must never turn into a hundred times the salary.
  for (const bad of ["100,50", "1,5", "1,00,000", "1,500,00", "1.500,25", "-5", "1e3", "0", "0.0000001", "", ".", "5.", "١٠٠", "18446744073710"]) assert.equal(parseMoney(bad), null, bad);
  assert.equal(parseMoney("18446744073709.551615"), (1n << 64n) - 1n);
});

test("amounts are written with cents, and never rounded", () => {
  assert.equal(formatMoney(1_500_000_000n), "1,500.00");
  assert.equal(formatMoney(100_100_000n), "100.10");
  assert.equal(formatMoney(1n), "0.000001");
  assert.equal(parseMoney(formatMoney(12_345_678_900_001n)), 12_345_678_900_001n);
});

test("a mistyped address is refused", () => {
  assert.equal(parseAddress(` ${ADA} `), ADA);
  assert.equal(parseAddress(ADA.toLowerCase()), ADA);
  assert.equal(parseAddress(ADA.replace("d8dA", "d8da")), null);
  assert.equal(parseAddress(ADA.slice(0, -1)), null);
});

test("people are read with name and address in either order", () => {
  const { people: read, unread } = readPeople(`Ada Lovelace, ${ADA}\n${BO}\t"Bo"\n\nno address here`);
  assert.deepEqual(read, [{ name: "Ada Lovelace", address: ADA }, { name: "Bo", address: BO }]);
  assert.deepEqual(unread, ["no address here"]);
  assert.deepEqual(readPeople(`Name;Wallet\nAda;${ADA}`).unread, []);
  assert.deepEqual(readPeople(`Bo\nAda;${ADA}`).unread, ["Bo"]);
});

test("pasted amounts match by name or address", () => {
  const { amounts, unread } = readAmounts(`Name,Amount\nada lovelace,"1,500.50"\n${BO.toLowerCase()} 99`, people);
  assert.deepEqual(amounts, { [ADA]: "1,500.50", [BO]: "99" });
  assert.deepEqual(unread, []);
  assert.deepEqual(readAmounts(`Ada Lovelace,${ADA},100`, people).amounts, { [ADA]: "100" });
});

test("an unclear line is reported and never guessed", () => {
  assert.equal(readAmounts("Bo\nAda Lovelace 5", people).unread[0]?.why, "no amount");
  const { amounts, unread } = readAmounts(["Ada Lovelace,100,50", "Eve,10", "Bo", `${ADA.replace("d8dA", "d8da")},5`, "Bo,1", "Bo,2"].join("\n"), people);
  assert.deepEqual(amounts, { [BO]: "1" });
  assert.deepEqual(unread.map((u) => u.why), ["unclear amount", "not an active contributor", "no amount", "mistyped address", "listed twice"]);
  const twins = [{ address: ADA, name: "Sam" }, { address: BO, name: "Sam" }] as const;
  assert.equal(readAmounts("Sam 5", twins).unread[0]!.why, "several people have this name");
});

test("a saved file cannot run a formula", () => {
  assert.equal(toCsv([["=1+1", 'a "b"', "1,500.00"]]), `\uFEFF"'=1+1","a ""b""","1,500.00"\r\n`);
});
