// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {EncryptedBudgetGuard} from "../src/EncryptedBudgetGuard.sol";
import {externalEuint64} from "encrypted-types/EncryptedTypes.sol";
import {VeilPayBase} from "./VeilPayBase.sol";

/// @notice Does the encrypted arithmetic reach the right verdict, and is the verdict enforced?
contract BudgetGuardTest is VeilPayBase {
    function setUp() public override {
        super.setUp();
        _fund(50_000 * USD);
        _setBudget(10_000 * USD, true);
    }

    function _verdict(uint256 id) internal returns (bool within, bool funded, bool approved) {
        EncryptedBudgetGuard.Verdict memory v = vault.getBatch(id).verdict;
        return (plaintextOf(v.withinBudget), plaintextOf(v.funded), plaintextOf(v.approved));
    }

    function test_totalIsTheSumOfThePayments() public {
        uint256 id = _submitPair(4_200 * USD, 3_800 * USD);
        assertEq(decrypt(vault.getBatch(id).total, address(vault), managerKey), 8_000 * USD);
    }

    function test_approvesWithinBudget() public {
        (bool within, bool funded, bool approved) = _verdict(_submitPair(4_000 * USD, 3_000 * USD));
        assertTrue(within && funded && approved);
    }

    function test_limitIsInclusive() public {
        (,, bool atLimit) = _verdict(_submitPair(6_000 * USD, 4_000 * USD));
        (,, bool overByOne) = _verdict(_submitPair(6_000 * USD, 4_000 * USD + 1));
        assertTrue(atLimit);
        assertFalse(overByOne);
    }

    function test_rejectsOverBudget_andSaysWhichCheckFailed() public {
        (bool within, bool funded, bool approved) = _verdict(_submitPair(9_000 * USD, 2_000 * USD));
        assertFalse(within);
        assertTrue(funded);
        assertFalse(approved);
    }

    function test_rejectsUnfunded_andSaysWhichCheckFailed() public {
        _setBudget(1_000_000 * USD, true);
        (bool within, bool funded, bool approved) = _verdict(_submitPair(40_000 * USD, 20_000 * USD));
        assertTrue(within);
        assertFalse(funded);
        assertFalse(approved);
    }

    /// @dev With a euint64 sum this batch would total 1,000 units and pass.
    function test_wrappingAmountsCannotSlipUnderTheLimit() public {
        uint256 id = _submitPair(type(uint64).max - 999, 2_000);
        assertEq(plaintextOf(vault.getBatch(id).total), uint256(type(uint64).max) + 1_001);
        (,, bool approved) = _verdict(id);
        assertFalse(approved);

        _execute(id);
        assertEq(_balance(alice), 0);
        assertEq(_balance(bob), 0);
    }

    function test_executingARejectedBatchPaysNobodyAndSpendsNothing() public {
        uint256 id = _submitPair(9_000 * USD, 2_000 * USD);
        _execute(id);

        assertEq(_balance(alice), 0);
        assertEq(_balance(bob), 0);
        assertEq(_balance(address(vault)), 50_000 * USD);
        assertEq(plaintextOf(vault.encryptedSpent()), 0);
        assertFalse(decrypt(vault.getBatch(id).verdict.approved, address(vault), managerKey));
    }

    function test_limitCoversTheWholeCycle() public {
        _execute(_submitPair(4_000 * USD, 2_000 * USD));
        assertEq(plaintextOf(vault.encryptedSpent()), 6_000 * USD);

        (,, bool approved) = _verdict(_submitPair(3_000 * USD, 2_000 * USD));
        assertFalse(approved, "6k + 5k is over 10k");
        (,, approved) = _verdict(_submitPair(3_000 * USD, 1_000 * USD));
        assertTrue(approved, "6k + 4k is exactly 10k");
    }

    /// @dev Two batches that each fit, but not together. The second approval is stale by the time it is used.
    function test_staleApprovalIsNotTrusted() public {
        uint256 first = _submitPair(4_000 * USD, 2_000 * USD);
        uint256 second = _submitPair(4_000 * USD, 2_000 * USD);
        (,, bool approved) = _verdict(second);
        assertTrue(approved);

        _execute(first);
        _execute(second);

        assertEq(_balance(alice), 4_000 * USD, "paid once");
        assertEq(plaintextOf(vault.encryptedSpent()), 6_000 * USD);
        (,, approved) = _verdict(second);
        assertFalse(approved);
    }

    function test_treasuryWithdrawnAfterApproval_paysNobody() public {
        uint256 id = _submitPair(4_000 * USD, 2_000 * USD);
        _withdraw(49_000 * USD);
        _execute(id);
        assertEq(_balance(alice), 0, "no partial payout from the remaining 1k");
        assertEq(_balance(bob), 0);
        assertEq(_balance(address(vault)), 1_000 * USD);
    }

    function test_recovery_raiseLimitThenReevaluate() public {
        uint256 id = _submitPair(9_000 * USD, 3_000 * USD);
        (,, bool approved) = _verdict(id);
        assertFalse(approved);

        _setBudget(12_000 * USD, false);
        vm.prank(manager);
        vault.reevaluateBatch(id);
        (,, approved) = _verdict(id);
        assertTrue(approved);

        _execute(id);
        assertEq(_balance(alice), 9_000 * USD);
        assertEq(_balance(bob), 3_000 * USD);
    }

    function test_adjustingKeepsSpending_newCycleResetsIt() public {
        _execute(_submitPair(4_000 * USD, 2_000 * USD));
        assertEq(vault.budgetCycle(), 1);

        _setBudget(20_000 * USD, false);
        assertEq(vault.budgetCycle(), 1);
        assertEq(plaintextOf(vault.encryptedSpent()), 6_000 * USD);

        _setBudget(20_000 * USD, true);
        assertEq(vault.budgetCycle(), 2);
        assertEq(plaintextOf(vault.encryptedSpent()), 0);
    }

    function test_limitLoweredBelowSpending_rejectsEverything() public {
        _execute(_submitPair(4_000 * USD, 2_000 * USD));
        _setBudget(5_000 * USD, false);
        (,, bool approved) = _verdict(_submitPair(0, 0));
        assertFalse(approved);
    }

    function test_noBudget_reverts() public {
        _organization();
        address[] memory team = new address[](1);
        team[0] = alice;
        uint64[] memory amounts = new uint64[](1);
        (externalEuint64[] memory handles, bytes memory proof) = _encryptAmounts(amounts, manager);
        vm.prank(manager);
        vm.expectRevert(EncryptedBudgetGuard.BudgetNotSet.selector);
        vault.submitBatch(team, handles, proof);
    }

    /// @dev The contract against a plaintext model, over random limits, treasuries and payments.
    /// forge-config: default.fuzz.runs = 64
    function testFuzz_matchesPlaintextModel(uint64 limit, uint64 extra, uint64 a, uint64 b) public {
        extra = uint64(bound(extra, 0, type(uint64).max - 50_000 * USD));
        _fund(extra);
        uint256 treasury = uint256(extra) + 50_000 * USD;
        _setBudget(limit, true);

        uint256 total = uint256(a) + b;
        bool expected = total <= limit && total <= treasury;

        uint256 id = _submitPair(a, b);
        _execute(id);

        assertEq(plaintextOf(vault.getBatch(id).verdict.approved), expected);
        assertEq(_balance(alice), expected ? a : 0);
        assertEq(_balance(bob), expected ? b : 0);
        assertEq(_balance(address(vault)), expected ? treasury - total : treasury);
        assertEq(plaintextOf(vault.encryptedSpent()), expected ? total : 0);
    }

    function _withdraw(uint64 amount) internal {
        (externalEuint64 value, bytes memory proof) = encryptUint64(amount, address(vault), owner);
        vm.prank(owner);
        vault.withdrawTreasury(value, proof);
    }
}
