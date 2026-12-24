/**
 * Records a live factory deployment, after checking it on chain.
 *
 *   node scripts/record-deployment.mjs <factory> <deployment tx hash> [demo vault]
 *   node scripts/record-deployment.mjs income <income proof> <deployment tx hash>
 *
 * Writes deployments/bsc-testnet.json and web/src/lib/deployment.ts, and fills in the README. Refuses anything that BNB testnet does not confirm.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createPublicClient, getAddress, http, parseAbi } from "viem";
import { bscTestnet } from "viem/chains";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const args = process.argv.slice(2);
const isIncome = args[0] === "income";
const [addressArg, hash, demoArg] = isIncome ? args.slice(1) : args;
if (!addressArg || !hash) {
  console.error("Usage: node scripts/record-deployment.mjs [income] <contract> <deployment tx hash> [demo vault]");
  process.exit(1);
}
// The endpoint is fixed on purpose: a local fork also reports chain id 97.
const client = createPublicClient({ chain: bscTestnet, transport: http("https://bsc-testnet-rpc.publicnode.com") });
const abi = parseAbi(["function vaultImplementation() view returns (address)", "function token() view returns (address)", "function isVault(address) view returns (bool)", "function factory() view returns (address)"]);
const recordFile = path.join(root, "deployments/bsc-testnet.json");
const contract = getAddress(addressArg);

const receipt = await client.getTransactionReceipt({ hash });
if (receipt.status !== "success" || !receipt.contractAddress || getAddress(receipt.contractAddress) !== contract) {
  throw new Error(`Transaction ${hash} did not deploy ${contract} on BNB testnet`);
}
const block = await client.getBlock({ blockNumber: receipt.blockNumber });
const read = (functionName, args = []) => client.readContract({ address: contract, abi, functionName, args });
const mined = { transaction: hash, block: Number(receipt.blockNumber), deployedAt: new Date(Number(block.timestamp) * 1000).toISOString(), deployer: getAddress(receipt.from) };

let record;
if (isIncome) {
  record = JSON.parse(fs.readFileSync(recordFile, "utf8"));
  if (getAddress(await read("factory")) !== record.factory) throw new Error(`${contract} does not belong to the recorded factory`);
  record.incomeProof = { address: contract, ...mined };
} else {
  const [implementation, token] = await Promise.all([read("vaultImplementation"), read("token")]);
  const demoVault = demoArg ? getAddress(demoArg) : null;
  if (demoVault && !(await read("isVault", [demoVault]))) throw new Error(`${demoVault} is not a vault of this factory`);
  // A new factory needs its own income proof contract, so an earlier one is not carried over.
  record = { chainId: 97, network: "BNB Smart Chain testnet", factory: contract, implementation, token, demoVault, ...mined };
}
const { factory, implementation, demoVault } = record;
const incomeProof = record.incomeProof?.address ?? null;
fs.writeFileSync(recordFile, `${JSON.stringify(record, null, 2)}\n`);
const literal = (v) => (v ? `"${v}"` : "null");
fs.writeFileSync(path.join(root, "web/src/lib/deployment.ts"), `/** Live VEILPAY deployment on BNB Smart Chain testnet. Written by scripts/record-deployment.mjs. */
export const deployment: { factory: \`0x\${string}\` | null; implementation: \`0x\${string}\` | null; demoVault: \`0x\${string}\` | null; incomeProof: \`0x\${string}\` | null } = {
  factory: ${literal(factory)},
  implementation: ${literal(implementation)},
  demoVault: ${literal(demoVault)},
  incomeProof: ${literal(incomeProof)},
};
`);
const readme = path.join(root, "README.md");
const link = (a) => `[\`${a}\`](https://testnet.bscscan.com/address/${a})`;
fs.writeFileSync(readme, fs.readFileSync(readme, "utf8")
  .replace(/<!-- factory -->.*?<!-- \/factory -->/, `<!-- factory -->${link(factory)}<!-- /factory -->`)
  .replace(/<!-- implementation -->.*?<!-- \/implementation -->/, `<!-- implementation -->${link(implementation)}<!-- /implementation -->`)
  .replace(/<!-- income -->.*?<!-- \/income -->/, `<!-- income -->${incomeProof ? link(incomeProof) : "not deployed yet"}<!-- /income -->`));
console.log(record);
