# Three-minute demo

One take on the live app, with four browser profiles prepared: **owner**, **contributor**, **landlord** and **no wallet**.

**Before you record**
- Create the organization, add three contributors with names, fund the treasury with 50,000 and set a limit of 20,000. Do this off camera: the first encryption downloads a key and takes up to a minute.
- Pay one payroll beforehand, so the contributor has a payslip.
- Keep a list of names and amounts ready. **Paste a list** on the new payroll page fills them in at once. One payroll holds up to 16 people.
- Submit one payroll under and one over the limit beforehand, and make one income proof. Open each once, so you know its result is ready.
- **Check that Zama's testnet is keeping up.** Submit a small payroll and read its result. It normally takes under 15 seconds. On 24 December 2026 new results were stuck for more than 80 minutes while Zama's status page showed no problem. If that happens, record another day, or use the prepared payrolls: values that are already computed still open in seconds.

**If you have a spare half minute**, show that the guard is enforced and not advice. Submit a payroll that fits. Withdraw most of the treasury. Then pay. The transaction confirms, and the page says *Nobody was paid*: the contract checked again and moved an encrypted zero.

| Time | On screen | Say |
|---|---|---|
| 0:00 | BscScan, an ordinary USDC transfer. Zoom in on the amount. | "This is payday on a public blockchain. Anyone can look up what a colleague earns. So companies do not pay salaries this way." |
| 0:25 | Landing page. Drag the glass. | "This is VEILPAY. The same payroll, seen by you and seen by BNB Chain. The amounts are encrypted with Zama's FHE, and they stay encrypted while the contract does the maths." |
| 0:50 | New payroll. Type three amounts, submit. | "I enter three salaries. My browser encrypts them, and the contract receives only ciphertext and a proof. It totals them without reading one." |
| 1:20 | Read the result, *This payroll fits the budget*. Pay. Then open the payroll over the limit. | "The Budget Guard compared an encrypted total with an encrypted limit. A manager gets yes or no, and never the limit. This is not a warning. The vault holds the money, and the guard runs again inside the payment. This one is over, and it cannot pay." |
| 1:50 | Contributor profile, `/pay`. Show what I earned. | "This is one of the people we just paid. One signature, and they see their own payslip. Nobody else's." |
| 2:05 | **Prove your income**, already filled in. Then the prepared proof in the landlord's profile: *Yes. Paid at least 4,000*. | "Now their landlord asks what they earn. They prove 'at least four thousand' from real payrolls. The contract adds them up without decrypting them, and the landlord gets one word: yes. Not the salary. No PDF can do that." |
| 2:35 | Privacy Center. Public observer, then Contributor. | "And this is what everybody else sees: none of these values. Every row is a live answer from the access list on chain. Addresses and timing are public, and we say so. Amounts are not." |
| 2:55 | Landing headline. | "Your payroll. Your numbers. Nobody else's." |
