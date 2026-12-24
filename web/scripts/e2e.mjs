/**
 * VEILPAY end to end, on BNB Smart Chain testnet, through the real Zama relayer, coprocessor and KMS.
 *
 *   node scripts/e2e.mjs                       live run (needs a funded OWNER in contracts/.env.testnet)
 *   RPC_URL=http://127.0.0.1:8545 REHEARSE=1   same transactions on a local fork. Encryption and proof checks are
 *                                              real, decryption is skipped: no coprocessor watches a fork.
 *
 * Writes the evidence (addresses, transaction hashes, assertions) to docs/evidence/e2e-latest.json.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createPublicClient, createWalletClient, http, parseAbi, parseEther, formatEther, decodeEventLog } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { bscTestnet as viemChain } from "viem/chains";
import { ZamaSDK, MemoryStorage } from "@zama-fhe/sdk";
import { createConfig } from "@zama-fhe/sdk/viem";
import { node } from "@zama-fhe/sdk/node";
import { bscTestnet } from "@zama-fhe/sdk/chains";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const env = Object.fromEntries(
  fs.readFileSync(path.join(root, "contracts/.env.testnet"), "utf8").split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]),
);
const REHEARSE = process.env.REHEARSE === "1";
const RPC = process.env.RPC_URL ?? "https://bsc-testnet-dataseed.bnbchain.org";
const deployed = JSON.parse(fs.readFileSync(path.join(root, "deployments/bsc-testnet.json"), "utf8"));
const FACTORY = process.env.FACTORY ?? deployed.factory;
const INCOME = process.env.INCOME_PROOF ?? deployed.incomeProof?.address;
const ACL = "0x9Adac873Ae2f737AF011f0778305Cff0B220ac36";
const USDC = "0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC";
const CUSDC = "0xbD875FBC6048461f703691793049Da082CeF9e78";
const USD = 1_000_000n;

const artifact = (n) => JSON.parse(fs.readFileSync(path.join(root, `contracts/out/${n}.sol/${n}.json`), "utf8")).abi;
const vaultAbi = artifact("ConfidentialPayrollVault");
const factoryAbi = artifact("VeilPayFactory");
const incomeAbi = artifact("IncomeProof");
const aclAbi = parseAbi(["function allow(bytes32,address)"]);
const erc20 = parseAbi(["function mint(address,uint256)", "function approve(address,uint256) returns (bool)"]);
const erc7984 = parseAbi([
  "function wrap(address,uint256) returns (bytes32)",
  "function setOperator(address,uint48)",
  "function confidentialBalanceOf(address) view returns (bytes32)",
]);

const chain = { ...viemChain, rpcUrls: { default: { http: [RPC] } } };
const pub = createPublicClient({ chain, transport: http(RPC, { retryCount: 5 }), pollingInterval: 1000 });

function actor(name) {
  const account = privateKeyToAccount(env[`${name}_PRIVATE_KEY`]);
  const wallet = createWalletClient({ account, chain, transport: http(RPC, { retryCount: 5 }) });
  const sdk = new ZamaSDK(createConfig({
    chains: [{ ...bscTestnet, network: RPC }], publicClient: pub, walletClient: wallet,
    storage: new MemoryStorage(), relayers: { 97: node() },
  }));
  return { name, account, address: account.address, wallet, sdk };
}
const [owner, manager, alice, bob, outsider] = ["OWNER", "MANAGER", "ALICE", "BOB", "OUTSIDER"].map(actor);

const evidence = { startedAt: new Date().toISOString(), network: REHEARSE ? "fork rehearsal" : "BNB Smart Chain Testnet (97)", factory: FACTORY, transactions: [], checks: [] };
const t0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0).padStart(3)}s]`, ...a);
function check(label, actual, expected) {
  const ok = actual === expected;
  evidence.checks.push({ label, ok, expected: String(expected), actual: String(actual) });
  log(ok ? "  ok  " : "  FAIL", label, ok ? "" : `expected ${expected}, got ${actual}`);
  if (!ok) process.exitCode = 1;
}
async function send(who, label, address, abi, functionName, args) {
  const { request } = await pub.simulateContract({ account: who.account, address, abi, functionName, args });
  const hash = await who.wallet.writeContract({ ...request, abi }); // the full ABI, so that a late revert has a name
  const receipt = await pub.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") throw new Error(`${label} reverted: ${hash}`);
  evidence.transactions.push({ label, from: who.name, hash, gasUsed: receipt.gasUsed.toString() });
  log(label.padEnd(42), hash, `gas ${receipt.gasUsed}`);
  return receipt;
}
const encrypt = (who, vault, values) => who.sdk.encrypt({
  values: values.map((value) => ({ value, type: "euint64" })), contractAddress: vault, userAddress: who.address,
});
const read = (address, abi, functionName, args = []) => pub.readContract({ address, abi, functionName, args });
/** The coprocessor computes after the block, so a fresh handle needs a moment before the KMS can serve it. */
async function decrypt(who, handles, contractAddress) {
  const inputs = handles.map((encryptedValue) => ({ encryptedValue, contractAddress }));
  for (let attempt = 1; ; attempt++) {
    try { const out = await who.sdk.decryption.decryptValues(inputs); return handles.map((h) => out[h]); }
    catch (e) { if (attempt === 8) throw e; await new Promise((r) => setTimeout(r, 3000)); }
  }
}
async function denied(who, handle, contractAddress) {
  try { await who.sdk.decryption.decryptValues([{ encryptedValue: handle, contractAddress }]); return "DECRYPTED"; }
  catch (e) {
    // Only the access list's own refusal counts. A network fault or a missing value is not a denial.
    if (e.name !== "NotEntitledError") return `${e.name}: ${e.message}`.slice(0, 200);
    (evidence.denials ??= []).push({ who: who.name, error: e.name, message: String(e.message) });
    return "denied";
  }
}

async function main() {
  const balance = await pub.getBalance({ address: owner.address });
  log(`owner ${owner.address} holds ${formatEther(balance)} tBNB`);
  if (balance < parseEther("0.004")) throw new Error("Fund the owner address with test BNB first.");
  if ((await pub.getBalance({ address: manager.address })) < parseEther("0.001")) {
    const hash = await owner.wallet.sendTransaction({ to: manager.address, value: parseEther("0.002") });
    await pub.waitForTransactionReceipt({ hash });
  }

  // The test wallets are reused between runs, so Alice may already hold cUSDC.
  const aliceBalance = async () => {
    const handle = await read(CUSDC, erc7984, "confidentialBalanceOf", [alice.address]);
    return /^0x0*$/.test(handle) ? 0n : (await decrypt(alice, [handle], CUSDC))[0];
  };
  const aliceBefore = REHEARSE ? 0n : await aliceBalance();

  const created = await send(owner, "Create organization", FACTORY, factoryAbi, "createOrganization", []);
  const vault = created.logs.map((l) => { try { return decodeEventLog({ abi: factoryAbi, ...l }); } catch { return null; } })
    .find((e) => e?.eventName === "OrganizationCreated").args.vault;
  evidence.vault = vault; log("vault", vault);

  await send(owner, "Add manager", vault, vaultAbi, "setManager", [manager.address, true]);
  await send(owner, "Add contributors", vault, vaultAbi, "addContributors", [[alice.address, bob.address]]);
  await send(owner, "Mint test USDC", USDC, erc20, "mint", [owner.address, 50_000n * USD]);
  await send(owner, "Approve wrapper", USDC, erc20, "approve", [CUSDC, 50_000n * USD]);
  await send(owner, "Shield USDC to cUSDC", CUSDC, erc7984, "wrap", [owner.address, 50_000n * USD]);
  await send(owner, "Let the vault pull for one hour", CUSDC, erc7984, "setOperator", [vault, Math.floor(Date.now() / 1000) + 3600]);

  const [fund, limit] = await Promise.all([encrypt(owner, vault, [50_000n * USD]), encrypt(owner, vault, [10_000n * USD])]);
  await send(owner, "Fund treasury (encrypted)", vault, vaultAbi, "fundTreasury", [fund.encryptedValues[0], fund.inputProof]);
  await send(owner, "Set budget (encrypted)", vault, vaultAbi, "setBudget", [limit.encryptedValues[0], limit.inputProof, true]);

  const team = [alice.address, bob.address];
  const over = await encrypt(manager, vault, [9_000n * USD, 2_000n * USD]);
  await send(manager, "Submit batch 0, over budget", vault, vaultAbi, "submitBatch", [team, over.encryptedValues, over.inputProof]);
  const within = await encrypt(manager, vault, [4_200n * USD, 3_100n * USD]);
  await send(manager, "Submit batch 1, within budget", vault, vaultAbi, "submitBatch", [team, within.encryptedValues, within.inputProof]);
  if (!REHEARSE) {
    const [b0, b1] = await Promise.all([0n, 1n].map((id) => read(vault, vaultAbi, "getBatch", [id])));
    const v = await decrypt(manager, [b0.verdict.withinBudget, b0.verdict.funded, b0.verdict.approved, b1.verdict.approved, b0.total, b1.total], vault);
    check("Batch 0 is over budget", v[0], false); check("Batch 0 is funded", v[1], true);
    check("Batch 0 is rejected", v[2], false); check("Batch 1 is approved", v[3], true);
    check("Batch 0 total", v[4], 11_000n * USD); check("Batch 1 total", v[5], 7_300n * USD);
  }
  await send(manager, "Execute batch 0 anyway", vault, vaultAbi, "executeBatch", [0n]);
  await send(manager, "Execute batch 1", vault, vaultAbi, "executeBatch", [1n]);
  try { await send(manager, "Replay batch 1", vault, vaultAbi, "executeBatch", [1n]); check("Replay is refused", "accepted", "reverted"); }
  catch (e) { check("Replay is refused", /BatchNotPending/.test(e.message) ? "reverted" : e.message.slice(0, 200), "reverted"); }

  if (!REHEARSE) {
    const pay = (id, who) => read(vault, vaultAbi, "getPayment", [id, who.address]);
    const [a0, a1, b1, limitH, spentH, treasuryH] = await Promise.all([
      pay(0n, alice), pay(1n, alice), pay(1n, bob), read(vault, vaultAbi, "encryptedLimit"), read(vault, vaultAbi, "encryptedSpent"),
      read(vault, vaultAbi, "encryptedTreasury"),
    ]);
    const [av, bv, bal, ov] = await Promise.all([
      decrypt(alice, [a0.paid, a1.paid], vault), decrypt(bob, [b1.paid], vault), aliceBalance(), decrypt(owner, [limitH, spentH, treasuryH], vault),
    ]);
    check("Alice received nothing from the rejected batch", av[0], 0n);
    check("Alice reads her own payment", av[1], 4_200n * USD);
    check("Bob reads his own payment", bv[0], 3_100n * USD);
    check("Alice's token balance grew by exactly her payment", bal - aliceBefore, 4_200n * USD);
    check("Owner reads the limit", ov[0], 10_000n * USD);
    check("Owner reads spending of approved batches only", ov[1], 7_300n * USD);
    check("Owner reads the treasury", ov[2], 42_700n * USD);
    check("Alice cannot read Bob's payment", await denied(alice, b1.paid, vault), "denied");
    check("Bob cannot read Alice's payment", await denied(bob, a1.paid, vault), "denied");
    check("Outsider cannot read Alice's payment", await denied(outsider, a1.paid, vault), "denied");
    check("Manager cannot read the limit", await denied(manager, limitH, vault), "denied");
    check("Manager cannot read the treasury", await denied(manager, treasuryH, vault), "denied");
  }
  if (INCOME) {
    // Alice proves to Bob that payroll 1 paid her enough. He gets the answer, and still not her pay.
    const { paid } = await read(vault, vaultAbi, "getPayment", [1n, alice.address]);
    await send(alice, "Let the proof count one payslip", ACL, aclAbi, "allow", [paid, INCOME]);
    const prove = async (minimum) => {
      const input = await encrypt(alice, INCOME, [minimum]);
      await send(alice, "Prove income to Bob", INCOME, incomeAbi, "prove", [vault, [1n], input.encryptedValues[0], input.inputProof, bob.address]);
      return read(INCOME, incomeAbi, "getProof", [(await read(INCOME, incomeAbi, "proofsBy", [alice.address])).at(-1)]);
    };
    const [enough, tooMuch] = [await prove(4_000n * USD), await prove(4_200n * USD + 1n)];
    if (!REHEARSE) {
      const answers = await decrypt(bob, [enough.holds, enough.minimum, tooMuch.holds], INCOME);
      check("Bob reads that Alice was paid at least 4,000", answers[0], true);
      check("Bob reads the amount it was compared with", answers[1], 4_000n * USD);
      check("One unit more than her pay is a no", answers[2], false);
      check("Bob still cannot read Alice's payment", await denied(bob, paid, vault), "denied");
      check("The owner cannot read the answer", await denied(owner, enough.holds, INCOME), "denied");
      check("Outsider cannot read the answer", await denied(outsider, enough.holds, INCOME), "denied");
    }
  }
  evidence.finishedAt = new Date().toISOString();
  if (!REHEARSE) {
    fs.mkdirSync(path.join(root, "docs/evidence"), { recursive: true });
    fs.writeFileSync(path.join(root, "docs/evidence/e2e-latest.json"), JSON.stringify(evidence, null, 2) + "\n");
  }
  log(`${evidence.checks.filter((c) => c.ok).length}/${evidence.checks.length} checks passed`);
}
main().catch((e) => { console.error(e.shortMessage ?? e.message, "\n", String(e.stack).slice(0, 900)); process.exitCode = 1; })
  .finally(() => process.exit());
