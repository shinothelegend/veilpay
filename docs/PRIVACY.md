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

"Owner" is the owner of that one organization. If you manage payroll for someone else, they can read every amount you submit there.

VEILPAY never marks a value as publicly decryptable.

## What is public

- The wallet addresses of the owner, managers and contributors, and their roles.
- The number of payrolls, when each was submitted, paid or cancelled, by whom, and how many people were in it.
- That a transfer took place from a vault to an address, without the amount.
- Every amount converted between USDC and cUSDC, in both directions. The app says so before you do it.
- That a limit was set or changed, but not its value.

## What the app does with your data

- Amounts are encrypted in the browser before a transaction is built. The app never sends, logs or stores the figures you type. Decrypted figures are cached by the Zama SDK in this browser's IndexedDB.
- Names of people and organizations stay in `localStorage`. On chain a contributor is only an address.
- The app has no server and no analytics, and the Zama SDK's telemetry is switched off.
- Your RPC provider and Zama's relayer see your IP address and which encrypted values you ask about. They do not receive amounts from the app.

## What can still be inferred

- **A small team.** If a company shields 8,000 USDC and then pays one person, an observer has a good guess.
- **A round trip.** Someone who converts their exact salary to USDC right after payday publishes it.
- **The limit, by its manager.** Each verdict is one bit. A manager who submits many payrolls can narrow down the limit. Submitting is on chain and visible to the owner, but it is not prevented.
