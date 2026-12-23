/**
 * Records a live factory deployment, after checking it on chain.
 *
 *   node scripts/record-deployment.mjs <factory> <deployment tx hash> [demo vault]
 *
 * Writes deployments/bsc-testnet.json and web/src/lib/deployment.ts, and fills in the README. Refuses anything that BNB testnet does not confirm.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createPublicClient, getAddress, http, parseAbi } from "viem";
import { bscTestnet } from "viem/chains";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const [factoryArg, hash, demoArg] = process.argv.slice(2);
if (!factoryArg || !hash) {
  console.error("Usage: node scripts/record-deployment.mjs <factory> <deployment tx hash> [demo vault]");
  process.exit(1);
}
// The endpoint is fixed on purpose: a local fork also reports chain id 97.
const client = createPublicClient({ chain: bscTestnet, transport: http("https://bsc-testnet-rpc.publicnode.com") });
const abi = parseAbi(["function vaultImplementation() view returns (address)", "function token() view returns (address)", "function isVault(address) view returns (bool)"]);
const factory = getAddress(factoryArg);

const receipt = await client.getTransactionReceipt({ hash });
if (receipt.status !== "success" || !receipt.contractAddress || getAddress(receipt.contractAddress) !== factory) {
  throw new Error(`Transaction ${hash} did not deploy ${factory} on BNB testnet`);
}
const block = await client.getBlock({ blockNumber: receipt.blockNumber });
const read = (functionName, args = []) => client.readContract({ address: factory, abi, functionName, args });
const [implementation, token] = await Promise.all([read("vaultImplementation"), read("token")]);
const demoVault = demoArg ? getAddress(demoArg) : null;
if (demoVault && !(await read("isVault", [demoVault]))) throw new Error(`${demoVault} is not a vault of this factory`);

const record = {
  chainId: 97, network: "BNB Smart Chain testnet", factory, implementation, token, demoVault,
  transaction: hash, block: Number(receipt.blockNumber), deployedAt: new Date(Number(block.timestamp) * 1000).toISOString(), deployer: getAddress(receipt.from),
};
fs.writeFileSync(path.join(root, "deployments/bsc-testnet.json"), `${JSON.stringify(record, null, 2)}\n`);
const literal = (v) => (v ? `"${v}"` : "null");
fs.writeFileSync(path.join(root, "web/src/lib/deployment.ts"), `/** Live VEILPAY deployment on BNB Smart Chain testnet. Written by scripts/record-deployment.mjs. */
export const deployment: { factory: \`0x\${string}\` | null; implementation: \`0x\${string}\` | null; demoVault: \`0x\${string}\` | null } = {
  factory: ${literal(factory)},
  implementation: ${literal(implementation)},
  demoVault: ${literal(demoVault)},
};
`);
const readme = path.join(root, "README.md");
const link = (a) => `[\`${a}\`](https://testnet.bscscan.com/address/${a})`;
fs.writeFileSync(readme, fs.readFileSync(readme, "utf8")
  .replace(/<!-- factory -->.*?<!-- \/factory -->/, `<!-- factory -->${link(factory)}<!-- /factory -->`)
  .replace(/<!-- implementation -->.*?<!-- \/implementation -->/, `<!-- implementation -->${link(implementation)}<!-- /implementation -->`));
console.log(record);
