# Threat model

The contracts have **not been audited**. They run on a testnet with tokens that have no value.

## What we protect

1. The confidentiality of salaries, totals, the limit, the spending and the treasury.
2. The integrity of payment: no payroll above the limit, none paid twice, nobody paid by an unauthorized caller.

## Who might attack, and what stops them

| Attacker | Attempt | Defence | Test |
|---|---|---|---|
| Anyone | Read an amount from storage, calldata or events | Only ciphertexts and handles are on chain. VEILPAY's events carry neither. The token's and FHEVM's events carry handles, which reveal nothing. | `Confidentiality.t.sol` |
| Contributor | Read a colleague's pay | The ACL grants each payment to that person, the submitting manager and the owner. | `Confidentiality.t.sol` |
| Manager | Read the limit, spending or treasury | Never granted. They get three yes/no answers. | `Confidentiality.t.sol` |
| Manager | Pay more than the limit, with two amounts that overflow | 128-bit sum | `BudgetGuard.t.sol` |
| Manager | Get an approval, then use it after the limit was lowered | The guard runs again in the payment transaction | `BudgetGuard.t.sol` |
| Manager | Pay the same payroll twice | The batch is closed before any transfer | `PayrollVault.t.sol` |
| Anyone | Replay or reuse someone else's encrypted input | The proof binds a ciphertext to one contract and one sender | `PayrollVault.t.sol` |
| Stranger | Add your wallet as a manager of *their* organization, so that salaries you type there become readable to them | The app never opens such an organization over one you own or chose, marks it as owned by someone else, and names the owner next to the submit button. The contract cannot prevent the invitation. | Browser check |
| Malicious token hook | Re-enter payment | Status changes first, plus a reentrancy guard | `PayrollVault.t.sol` |
| Removed manager | Keep paying | Role checked on every call | `PayrollVault.t.sol` |

## What we do not protect against

- **Granted access is permanent.** FHEVM cannot revoke read access to a handle. A removed manager keeps the payrolls they submitted. A former owner keeps everything up to the transfer, and gets nothing created after it.
- **A new owner** cannot read the individual amounts of payrolls that were already waiting when they took over. They can cancel them.
- **Probing.** A manager can learn about the limit from repeated answers.
- **Collusion.** Two people who compare payslips learn both.
- **A compromised device or wallet.** Whoever holds the key reads what the key may read. While a permit is valid, up to a day, someone at the same unlocked browser can reveal figures without a new signature.
- **Exported files.** CSV files and printed payslips are plain text outside the system.
- **A blocked recipient.** The token can block addresses. A blocked contributor makes the whole payroll revert. It stays pending, and can be cancelled and submitted again without them.
- **False employment.** Any organization can list any address. "On a payroll" is a claim by whoever controls the vault, not a verified fact.

## Whom you have to trust

- **Zama's protocol operators.** The coprocessor must compute correctly and the key management network must honour the ACL. Enough colluding key holders could decrypt everything. VEILPAY makes no privacy claim against them.
- **The operator of the test token.** cUSDC on BNB testnet is an upgradeable contract that its owner can pause, and it can block addresses. A bad upgrade could affect every balance, including your treasury.
- **The site you load.** A malicious copy of the frontend could read what you type. You can build it yourself from this repository. The app's content security policy lets the browser connect only to the services listed in the [privacy model](PRIVACY.md), which makes it harder for an injected script to send figures away. It is not a complete barrier: a script could still open another page, or write to an S3 bucket of its own.
- **BNB Smart Chain testnet** for ordering and availability.
