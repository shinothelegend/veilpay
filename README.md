# VEILPAY

**Your payroll. Your numbers. Nobody else's.**

VEILPAY is confidential payroll on BNB Smart Chain, built with Zama's FHEVM. Salaries, totals and the spending limit are encrypted in the browser and stay encrypted on chain, even while the contract adds them up and checks them against the budget.

**Live app: [veilpay-mocha.vercel.app](https://veilpay-mocha.vercel.app)** on BNB testnet. You need a browser wallet and a little test BNB.

![VEILPAY landing page](docs/images/landing.png)

![The owner's workspace on BNB testnet, with figures decrypted](docs/images/overview.png)

> Testnet software with test tokens that have no value. The contracts have not been audited.

## What it does

- **Budget Guard.** The contract compares an encrypted payroll with an encrypted limit. The payroll manager learns whether it fits, and never the limit. The vault holds the funds and repeats the check inside the payment, so the rule is enforced and not advisory.
- **Proof of income.** A contributor proves to a landlord or a bank that they were paid at least a certain amount. The contract adds up real payrolls under encryption, and the other person reads a yes or a no, never the salary. On an open ledger there is nothing left to prove, and a payslip as PDF shows everything and can be forged.
- **Private payslips.** Each contributor reads their own payment with their own wallet. Colleagues and the public cannot.
- **Separated roles.** The owner sets the limit and controls the treasury. Managers prepare and pay payrolls without seeing either.
- **Privacy Center.** Look at your organization as the public, the administrator or a contributor. Every row is a live read of the on-chain access list.
- **Made for every month.** Repeat the last payroll, paste names and amounts from a spreadsheet, save payrolls and payslips as CSV, print a payslip as PDF, and hand the organization to a new owner with a link.
- **Costs over time.** Owners see what each payroll cost, and contributors what they earned. Until you reveal them, every column has the same height, so the chart gives nothing away.
- **Careful on screen.** Revealed figures cover themselves after five quiet minutes, or a time you choose. Light and dark themes follow your system.
- **No backend.** No server, no database, no analytics. Decrypted figures stay in the memory of the open tab and are never written to disk.

It hides amounts. It does not hide wallet addresses, timing or headcount. See the [privacy model](docs/PRIVACY.md) and the [threat model](docs/THREAT_MODEL.md).

## Addresses

BNB Smart Chain testnet, chain ID 97.

| Contract | Address |
|---|---|
| VEILPAY factory | <!-- factory -->[`0xb29E601D2219a055450E80a67D7148c8bCF76BFd`](https://testnet.bscscan.com/address/0xb29E601D2219a055450E80a67D7148c8bCF76BFd)<!-- /factory --> |
| Vault implementation | <!-- implementation -->[`0x6D48d2556666E78c5a9B3D2f456161FE94d73387`](https://testnet.bscscan.com/address/0x6D48d2556666E78c5a9B3D2f456161FE94d73387)<!-- /implementation --> |
| Income proof | <!-- income -->[`0x7cB2e032941103a859E452de30EE5b414D75191D`](https://testnet.bscscan.com/address/0x7cB2e032941103a859E452de30EE5b414D75191D)<!-- /income --> |
| cUSDC, Zama's ERC-7984 test token | [`0xbD875FBC6048461f703691793049Da082CeF9e78`](https://testnet.bscscan.com/address/0xbD875FBC6048461f703691793049Da082CeF9e78) |
| USDC, its underlying test token | [`0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC`](https://testnet.bscscan.com/address/0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC) |
| Zama's wrapper registry, which lists the pair | [`0x84c5B9669b1BA109D31096c64AFEF1473Ac4Db43`](https://testnet.bscscan.com/address/0x84c5B9669b1BA109D31096c64AFEF1473Ac4Db43) |

The deployed bytecode of both VEILPAY contracts matches the source in this repository exactly, checked by Sourcify ([factory](https://repo.sourcify.dev/97/0xb29E601D2219a055450E80a67D7148c8bCF76BFd), [vault](https://repo.sourcify.dev/97/0x6D48d2556666E78c5a9B3D2f456161FE94d73387)).

FHEVM's own addresses come from `ZamaConfig` in `@fhevm/solidity` and the `bscTestnet` preset in `@zama-fhe/sdk`. They are not copied by hand.

## Run the app

You need Node.js 22 or newer and a browser wallet.

```bash
cd web
npm install
npm run dev
```

Open http://localhost:3210. Every setting is optional and explained in [`web/.env.example`](web/.env.example). To send transactions you need a little test BNB from the [faucet](https://docs.bnbchain.org/bnb-smart-chain/developers/faucet/). The app mints test USDC for you.

**A first payroll.** Create an organization, add funds, set a spending limit, add contributors, then submit a payroll. Read the result and pay. Switch to a contributor's wallet and open `/pay`.

`npm test` checks the rules that protect a payment from a typo: an unclear amount or a mistyped address is refused, never guessed. It also checks that decrypted figures are not written to disk.

## Work on the contracts

You need [Foundry](https://getfoundry.sh).

```bash
cd contracts
npm install
forge test --no-match-path "test/fork/*"   # 61 tests, offline
forge test --match-path "test/fork/*"      # against the live token on a fork of BNB testnet
```

The unit tests cover the guard's arithmetic, including a fuzz test against a plaintext model and an overflow attack. They check who can decrypt what for every encrypted value, and roles, replay, reentrancy, failed transfers and the FHEVM work limits.

### Deploy

```bash
cd contracts
cast wallet import veilpay --interactive
forge script script/Deploy.s.sol --rpc-url bnb_smart_chain_testnet --account veilpay --broadcast --legacy --with-gas-price 100000000
cd ../web
node scripts/record-deployment.mjs <factory> <transaction hash>
```

The fee is set explicitly because Forge underestimates it on this network, which leaves the transaction stuck. The script refuses any chain other than BNB testnet, and any token that Zama's registry does not list. The second command checks the deployment on chain before it writes the address into the app.

### End to end, on the live network

```bash
cd web
node scripts/e2e.mjs
```

Runs a full payroll with five wallets through Zama's live relayer, including real decryption and the denials. It reads throwaway keys from `contracts/.env.testnet`, which is never committed, and writes the transaction hashes to `docs/evidence/`. The [latest run](docs/evidence/e2e-latest.json) passed all 19 checks on BNB testnet.

## Repository

```text
contracts/src        five contracts
contracts/test       unit, confidentiality, fuzz and fork tests
web/src/app          landing page, workspace (/app), contributor dashboard (/pay), ownership hand-over (/accept)
web/src/hooks        encryption, decryption, transactions, chain state
web/test             amounts, addresses, pasted lists, what may be stored
web/scripts          end-to-end run, deployment record, ABI sync
docs                 architecture, privacy model, threat model, demo script
```

- [Architecture](docs/ARCHITECTURE.md)
- [Privacy model](docs/PRIVACY.md)
- [Threat model and security considerations](docs/THREAT_MODEL.md)
- [Three-minute demo](docs/DEMO.md)

## License

[MIT](LICENSE)

The 3D objects were modelled and path-traced for this project ([kit](docs/ART-3D.md)). The glass in the hero adapts the MIT-licensed lens shader from nick-skills ([license](docs/THIRD_PARTY.md)).
