import assert from "node:assert/strict";
import { test } from "node:test";
import { figureStorage, forgetSavedFigures } from "../src/lib/figure-storage";

function fakeDisk(entries: [string, unknown][] = []) {
  const map = new Map<string, unknown>(entries);
  return {
    map,
    get: async <T>(key: string) => (map.get(key) as T | undefined) ?? null,
    set: async (key: string, value: unknown) => void map.set(key, value),
    delete: async (key: string) => void map.delete(key),
  };
}

test("decrypted figures never reach the disk, permits do", async () => {
  const disk = fakeDisk();
  const storage = figureStorage(disk);
  await storage.set("zama:decrypt:0xA:0xB:0x1", 1_500_000_000n);
  await storage.set("zama:decrypt:keys", ["zama:decrypt:0xA:0xB:0x1"]);
  await storage.set("permits:0xA", "signed");
  assert.deepEqual([...disk.map.keys()], ["permits:0xA"]);
  assert.equal(await storage.get("zama:decrypt:0xA:0xB:0x1"), 1_500_000_000n);
  assert.equal(await storage.get("permits:0xA"), "signed");
  await storage.delete("zama:decrypt:0xA:0xB:0x1");
  assert.equal(await storage.get("zama:decrypt:0xA:0xB:0x1"), null);
});

test("figures saved by an earlier version are removed, and nothing else is", async () => {
  const disk = fakeDisk([["zama:decrypt:a", 1n], ["zama:decrypt:b", true], ["zama:decrypt:keys", ["zama:decrypt:a", "zama:decrypt:b"]], ["keypair:0xA", "key"]]);
  await forgetSavedFigures(disk);
  assert.deepEqual([...disk.map.keys()], ["keypair:0xA"]);
  await forgetSavedFigures(disk);
});
