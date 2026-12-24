# Architecture

## The path of one salary

```mermaid
flowchart LR
  W["User wallet<br/>types 4,200.00"] --> F["Frontend encryption<br/>browser, WASM worker<br/>ciphertext + proof"]
  F --> B["BNB Smart Chain testnet<br/>VEILPAY vault<br/>stores handles, runs the guard"]
  B <--> Z["Zama FHE infrastructure<br/>coprocessor computes on ciphertext<br/>ACL decides who may read"]
  Z --> D["Authorized decryption<br/>permit signed by the reader<br/>4,200.00 in their browser only"]
```

The amount exists as a number at the two ends. In between there are only ciphertexts and *handles*, 32-byte references to them.

1. The browser encrypts the amounts of a payroll together, bound to one vault and one sender, and gets one input proof for all of them.
2. The vault checks the proof on chain (`FHE.fromExternal`). A ciphertext made for another contract or another sender is refused.
3. The vault asks for additions, comparisons and selections. BNB Chain orders them. Zama's coprocessor computes them on ciphertext.
4. The vault grants read access per handle and per address in the FHEVM access control list (ACL).
5. A reader signs an EIP-712 permit. Zama's key management network checks the ACL and returns the value re-encrypted for that reader's session key.

## Contracts

```mermaid
flowchart TB
  Factory["VeilPayFactory<br/>one per deployment"] -->|clones| Vault["ConfidentialPayrollVault<br/>one per organization"]
  Vault --- Access["PayrollAccessManager<br/>owner, managers"]
  Vault --- Guard["EncryptedBudgetGuard<br/>limit, spent, verdict"]
  Vault -->|confidentialTransfer| Token["cUSDC<br/>Zama's ERC-7984 test token"]
```

| Contract | Job |
|---|---|
| [`VeilPayFactory`](../contracts/src/VeilPayFactory.sol) | Creates one vault per organization as a minimal clone. Indexes which wallets have a workspace or an employer, so the app needs no server and no event indexer. |
| [`ConfidentialPayrollVault`](../contracts/src/ConfidentialPayrollVault.sol) | Holds the treasury. Contributors, payroll batches, payment. |
| [`EncryptedBudgetGuard`](../contracts/src/EncryptedBudgetGuard.sol) | Encrypted limit and spending. Produces the verdict. |
| [`IncomeProof`](../contracts/src/IncomeProof.sol) | Stands beside the vaults and changes nothing in them. Adds up a contributor's own payments and compares them with an encrypted minimum, for one reader. |
| [`PayrollAccessManager`](../contracts/src/PayrollAccessManager.sol) | Who may call what. Two-step ownership transfer. |

There is no admin key over the vaults, no upgrade path and no fee.

## The Budget Guard

For a payroll with encrypted amounts `a₁ … aₙ`:

```text
total        = a₁ + … + aₙ                       euint128
withinBudget = spent + total ≤ limit             ebool
funded       = total ≤ treasury                  ebool
approved     = withinBudget AND funded           ebool
payoutᵢ      = select(approved, aᵢ, 0)           euint64
spent        = spent + select(approved, total, 0)
```

Three decisions make this a guard and not a hint:

- **It is enforced.** The vault holds the money, and `executeBatch` is the only way from the treasury to a contributor. Every payout passes through the `select`.
- **It runs again at payment.** The verdict computed at submission is information for the manager. Payment uses a fresh one, evaluated in the same transaction against the current limit, spending and balance. An approval that went stale cannot pay.
- **It sums in 128 bits.** Two large 64-bit amounts could wrap around to a small total and slip under the limit. The sum cannot wrap in `euint128`. A test covers this attack.

A contract cannot revert on an encrypted condition without revealing it. So a payroll that fails the guard still executes, moves an encrypted zero to everyone, spends nothing and closes. The app blocks this path: it only offers payment after the manager has read an approval.

## Income proofs

```text
holds = paid₁ + … + paidₙ ≥ minimum              ebool, readable by the contributor and one other person
```

The contributor first allows the `IncomeProof` contract to use the chosen payments, by calling FHEVM's access list from their own wallet. Then `prove` reads those payments from the vault itself, so nobody can type them in. `paid` is what the token really moved: a payroll that failed the guard counts as zero.

The minimum is encrypted as well. People mostly send proofs that hold, so a public minimum would tell everyone roughly what they earn.

## Limits

A payroll holds up to 16 people. FHEVM caps the homomorphic work in one transaction, and payment is the heavy step because the token transfers depend on each other.

| 16 people | Work units | Depth |
|---|---|---|
| Submit | 1,075,576 | 857,032 |
| Execute | 11,293,152 | 4,181,000 |
| Cap on BNB testnet | 20,000,000 | 5,000,000 |

## Frontend

Next.js App Router, React, TypeScript, Tailwind, Motion, Wagmi and Viem, with `@zama-fhe/sdk` and `@zama-fhe/react-sdk`. There is no backend: no API routes, no database, no analytics.

| Where | What |
|---|---|
| `web/src/hooks/use-operations.tsx` | Runs encryption, simulation, signature and confirmation. Each status names a step that is really happening. |
| `web/src/hooks/use-figures.tsx` | Permits and decryption. Asks the on-chain ACL before it asks for a value, and joins requests. Values a person typed in are requested apart from calculated ones, so a slow coprocessor does not hold them back. |
| `web/src/hooks/use-workspace.tsx` | Organizations, roles and vault state, read from the factory and the vault. |
| `web/src/components/perspectives.tsx` | Privacy Center. Every row is an ACL read for the address in question. |

The browser stores contributor names, organization names, transaction hashes, the chosen theme and the time before figures are covered in `localStorage`. The Zama SDK stores its session key and the permit in IndexedDB. `web/src/lib/figure-storage.ts` keeps decrypted values out of it, in memory. None of this leaves the device.
