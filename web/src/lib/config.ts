import { parseAbi, type Address } from "viem";
import { deployment } from "./deployment";

export const CHAIN_ID = 97;
export const EXPLORER = "https://testnet.bscscan.com";
/** The docs page and not the faucet itself: that one asks for a mainnet balance, and this lists the alternatives. */
export const FAUCET = "https://docs.bnbchain.org/bnb-smart-chain/developers/faucet/";
export const REPO = process.env.NEXT_PUBLIC_REPO_URL || "https://github.com/shinothelegend/veilpay";

export const RPC_URL = process.env.NEXT_PUBLIC_RPC_URL || "https://bsc-testnet-dataseed.bnbchain.org";
export const LOGS_RPC_URL = process.env.NEXT_PUBLIC_LOGS_RPC_URL || "https://bsc-testnet-rpc.publicnode.com";

export const FACTORY = (process.env.NEXT_PUBLIC_FACTORY_ADDRESS || deployment.factory) as Address | null;

/** Proves "paid at least X" to one person. Without an address the app does not offer it. */
export const INCOME_PROOF = (process.env.NEXT_PUBLIC_INCOME_PROOF_ADDRESS || deployment.incomeProof) as Address | null;

/** Zama's official test tokens on BNB testnet, as listed in the on-chain wrapper registry. */
export const USDC: Address = "0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC";
export const CUSDC: Address = "0xbD875FBC6048461f703691793049Da082CeF9e78";
/** FHEVM access control list on BNB testnet. */
export const ACL: Address = "0x9Adac873Ae2f737AF011f0778305Cff0B220ac36";

export const DECIMALS = 6;
export const MAX_BATCH_SIZE = 16;
export const ZERO_HANDLE = `0x${"0".repeat(64)}` as const;

export const aclAbi = parseAbi([
  "function persistAllowed(bytes32 handle, address account) view returns (bool)",
  "function isAllowedForDecryption(bytes32 handle) view returns (bool)",
  "function allow(bytes32 handle, address account)",
  "function multicall(bytes[] data) payable returns (bytes[])",
]);

export const usdcAbi = parseAbi([
  "function mint(address to, uint256 amount)",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function balanceOf(address account) view returns (uint256)",
]);

export const cusdcAbi = parseAbi([
  "function wrap(address to, uint256 amount) returns (bytes32)",
  "function setOperator(address operator, uint48 until)",
  "function isOperator(address holder, address spender) view returns (bool)",
  "function confidentialBalanceOf(address account) view returns (bytes32)",
]);

export const txUrl = (hash: string) => `${EXPLORER}/tx/${hash}`;
export const addressUrl = (address: string) => `${EXPLORER}/address/${address}`;
