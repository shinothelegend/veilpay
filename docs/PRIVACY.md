# Privacy model

VEILPAY hides **amounts**. It does not hide **who** takes part or **when**.

## Who can read what

Enforced by the FHEVM access control list, set in the contracts, and checked in [`Confidentiality.t.sol`](../contracts/test/Confidentiality.t.sol).

| Encrypted value | Owner | Manager who submitted it | Other managers | Contributor | Public |
|---|---|---|---|---|---|
| Treasury balance | yes | no | no | no | no |
| Spending limit | yes | no | no | no | no |
| Spent this cycle | yes | no | no | no | no |
| Payroll total | yes | yes | no | no | no |
| Budget verdict (three yes/no answers) | yes | yes | no | no | no |
| Requested amount per person | yes | yes | no | no | no |
| Amount paid per person | yes | yes | no | their own only | no |

An income proof adds two values, with their own readers. They are checked in [`IncomeProof.t.sol`](../contracts/test/IncomeProof.t.sol).

| Encrypted value | The contributor who made it | The person it was made for | Employer, managers, public |
|---|---|---|---|
| The minimum it was compared with | yes | yes | no |
| The answer, yes or no | yes | yes | no |

The person it was made for gets no access to a payment, and nobody gets access to the sum.

"Owner" is the owner of that one organization. If you manage payroll for someone else, they can read every amount you submit there.

VEILPAY never marks a value as publicly decryptable.

## What is public

- The wallet addresses of the owner, managers and contributors, and their roles.
- The number of payrolls, when each was submitted, paid or cancelled, by whom, and how many people were in it.
- That a transfer took place from a vault to an address, without the amount.
- Every amount converted between USDC and cUSDC, in both directions. The app says so before you do it.
- That a limit was set or changed, but not its value.
- That someone made an income proof, for which address, and which payrolls it counts. Not the minimum or the answer.

## What the app does with your data

- Amounts are encrypted in the browser before a transaction is built. The app never sends, logs or stores the figures you type. Decrypted figures stay in the memory of the open tab. They are never written to disk, so after a reload they are decrypted again.
- One signature creates a permit for at most ten contracts: cUSDC, your organization and the employers on screen. It lasts one day, is kept in this browser's IndexedDB, and can be removed in Settings. Its session key stays for up to 30 days, and needs a new signature before it can request anything.
- **What you export is no longer encrypted.** A payroll or a list of payslips saved as CSV, and a printed payslip, hold plain amounts. The app says so before it saves a CSV file. Keep the files as safe as any salary list.
- Revealed figures are covered again after five minutes without activity. You can change this in Settings. It protects a screen you walked away from. It is not encryption, and the permit stays valid until it expires or you remove it.
- Names of people and organizations stay in `localStorage`. On chain a contributor is only an address.
- The app has no server and no analytics, and the Zama SDK's telemetry is switched off.
- These services see your IP address: two BNB testnet nodes, Zama's relayer, the Ethereum testnet node Zama's SDK uses to verify keys, and the Amazon S3 bucket that holds the public encryption key. The BNB nodes and the relayer also see which encrypted values you ask about. None of them receives an amount from the app.

## What can still be inferred

- **A small team.** If a company shields 8,000 USDC and then pays one person, an observer has a good guess.
- **A round trip.** Someone who converts their exact salary to USDC right after payday publishes it.
- **An income, by whoever collects proofs.** Several proofs with different minimums narrow a salary down. Only the contributor can make one.
- **The limit, by its manager.** Each verdict is one bit. A manager who submits many payrolls can narrow down the limit. Submitting is on chain and visible to the owner, but it is not prevented.
