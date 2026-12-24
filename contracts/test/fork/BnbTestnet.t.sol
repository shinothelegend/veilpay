// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IERC7984} from "@openzeppelin/confidential-contracts/interfaces/IERC7984.sol";
import {euint64, externalEuint64} from "encrypted-types/EncryptedTypes.sol";
import {IACL} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {IncomeProof} from "../../src/IncomeProof.sol";
import {VeilPayFactory} from "../../src/VeilPayFactory.sol";
import {MockUSDC, MockConfidentialUSDC} from "../mocks/MockTokens.sol";
import {VeilPayBase} from "../VeilPayBase.sol";

/// @notice The same payroll against the token and the FHEVM contracts that are live on BNB testnet.
/// @dev Run with `forge test --match-path "test/fork/*"`. Needs network access. The coprocessor is emulated by
/// the forge library; the ciphertext path is covered by the end-to-end script in web/scripts.
contract BnbTestnetForkTest is VeilPayBase {
    address internal constant USDC_MOCK = 0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC;
    address internal constant LIVE_FACTORY = 0xb29E601D2219a055450E80a67D7148c8bCF76BFd;
    address internal constant CUSDC_MOCK = 0xbD875FBC6048461f703691793049Da082CeF9e78;

    function setUp() public override {
        fhevm.createSelectFork(getFhevmChain("bnb_smart_chain_testnet"));
        // Labels nobody else uses, so none of these accounts has a balance from before the fork.
        (owner, ownerKey) = makeAddrAndKey("veilpay fork owner");
        (manager, managerKey) = makeAddrAndKey("veilpay fork manager");
        (alice, aliceKey) = makeAddrAndKey("veilpay fork alice");
        (bob, bobKey) = makeAddrAndKey("veilpay fork bob");
        usdc = MockUSDC(USDC_MOCK);
        cusdc = MockConfidentialUSDC(CUSDC_MOCK);
        factory = new VeilPayFactory(IERC7984(CUSDC_MOCK));
        // The live total supply is a real ciphertext that a fork cannot read. A wrapper at rate 1 can never have
        // minted more than the USDC it holds.
        forkUnknown(cusdc.confidentialTotalSupply(), uint64(usdc.balanceOf(CUSDC_MOCK)));
        _organization();
    }

    function test_fork_payrollOnTheRealToken() public {
        assertEq(block.chainid, 97);
        _fund(50_000 * USD);
        assertEq(decrypt(vault.encryptedTreasury(), address(vault), ownerKey), 50_000 * USD);
        _setBudget(10_000 * USD, true);

        uint256 rejected = _submitPair(9_000 * USD, 2_000 * USD);
        assertFalse(decrypt(vault.getBatch(rejected).verdict.approved, address(vault), managerKey));
        _execute(rejected);
        assertEq(_balance(alice), 0);

        uint256 approved = _submitPair(4_000 * USD, 3_000 * USD);
        assertTrue(decrypt(vault.getBatch(approved).verdict.approved, address(vault), managerKey));
        _execute(approved);

        assertEq(decrypt(cusdc.confidentialBalanceOf(alice), CUSDC_MOCK, aliceKey), 4_000 * USD);
        assertEq(decrypt(vault.getPayment(approved, bob).paid, address(vault), bobKey), 3_000 * USD);
        assertEq(decrypt(vault.encryptedTreasury(), address(vault), ownerKey), 43_000 * USD);
    }

    /// @dev The access list is the live one, so this also shows that a wallet may share its own payslip.
    function test_fork_incomeProofOnTheLiveFactory() public {
        factory = VeilPayFactory(LIVE_FACTORY);
        _organization();
        IncomeProof income = new IncomeProof(factory);
        _fund(10_000 * USD);
        _setBudget(10_000 * USD, true);
        _execute(_submitPair(4_000 * USD, 3_000 * USD));

        bytes32 paid = euint64.unwrap(vault.getPayment(0, alice).paid);
        vm.prank(alice);
        IACL(ZamaConfig.getCoprocessorConfig().ACLAddress).allow(paid, address(income));

        (externalEuint64 minimum, bytes memory proof) = encryptUint64(4_000 * USD, address(income), alice);
        vm.prank(alice);
        uint256 id = income.prove(address(vault), new uint256[](1), minimum, proof, bob);
        assertTrue(decrypt(income.getProof(id).holds, address(income), bobKey));
    }

    function test_fork_tokenIsOfficiallyRegistered() public view {
        (bool ok, bytes memory data) = 0x84c5B9669b1BA109D31096c64AFEF1473Ac4Db43
        .staticcall(abi.encodeWithSignature("getConfidentialTokenAddress(address)", USDC_MOCK));
        assertTrue(ok);
        (bool valid, address registered) = abi.decode(data, (bool, address));
        assertTrue(valid);
        assertEq(registered, CUSDC_MOCK);
    }
}
