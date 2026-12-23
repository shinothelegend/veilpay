// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {euint64, externalEuint64} from "encrypted-types/EncryptedTypes.sol";
import {FhevmHCUMeter} from "@fhevm/forge/IFhevm.sol";
import {IERC7984} from "@openzeppelin/confidential-contracts/interfaces/IERC7984.sol";
import {Initializable} from "@openzeppelin/contracts/proxy/utils/Initializable.sol";
import {ConfidentialPayrollVault} from "../src/ConfidentialPayrollVault.sol";
import {PayrollAccessManager} from "../src/PayrollAccessManager.sol";
import {VeilPayFactory} from "../src/VeilPayFactory.sol";
import {IVeilPayRegistry} from "../src/IVeilPayRegistry.sol";
import {MockConfidentialUSDC, ReentrantToken} from "./mocks/MockTokens.sol";
import {VeilPayBase} from "./VeilPayBase.sol";

/// @notice Roles, state machine, replay protection, failure handling and limits.
contract PayrollVaultTest is VeilPayBase {
    function setUp() public override {
        super.setUp();
        _fund(50_000 * USD);
        _setBudget(10_000 * USD, true);
    }

    // --- Happy path --------------------------------------------------------------------------------

    function test_fullPayroll() public {
        uint256 id = _submitPair(4_000 * USD, 3_000 * USD);
        assertEq(uint8(vault.getBatch(id).status), uint8(ConfidentialPayrollVault.BatchStatus.Pending));
        assertEq(vault.paidBatchesOf(alice).length, 0);

        _execute(id);

        ConfidentialPayrollVault.Batch memory batch = vault.getBatch(id);
        assertEq(uint8(batch.status), uint8(ConfidentialPayrollVault.BatchStatus.Executed));
        assertEq(batch.closedBy, manager);
        assertEq(batch.closedBlock, block.number);
        assertEq(_balance(alice), 4_000 * USD);
        assertEq(_balance(bob), 3_000 * USD);
        assertEq(_balance(address(vault)), 43_000 * USD);
        assertEq(vault.paidBatchesOf(alice)[0], id);
    }

    function test_ownerCanRunPayrollAlone() public {
        address[] memory team = new address[](1);
        team[0] = alice;
        uint64[] memory amounts = new uint64[](1);
        amounts[0] = 5 * USD;
        uint256 id = _submit(team, amounts, owner);
        vm.prank(owner);
        vault.executeBatch(id);
        assertEq(_balance(alice), 5 * USD);
    }

    // --- Authorization -----------------------------------------------------------------------------

    function test_onlyManagersRunPayroll() public {
        uint256 id = _submitPair(1, 1);
        (externalEuint64[] memory handles, bytes memory proof) = _encryptAmounts(new uint64[](1), outsider);
        address[] memory team = new address[](1);
        team[0] = alice;
        bytes memory denied = abi.encodeWithSelector(PayrollAccessManager.NotManager.selector, outsider);

        vm.startPrank(outsider);
        vm.expectRevert(denied);
        vault.submitBatch(team, handles, proof);
        vm.expectRevert(denied);
        vault.executeBatch(id);
        vm.expectRevert(denied);
        vault.reevaluateBatch(id);
        vm.expectRevert(denied);
        vault.cancelBatch(id);
        vm.stopPrank();
    }

    function test_managersCannotTouchBudgetTreasuryOrRoster() public {
        (externalEuint64 value, bytes memory proof) = encryptUint64(1, address(vault), manager);
        address[] memory team = new address[](1);
        team[0] = manager;
        bytes memory denied = abi.encodeWithSelector(PayrollAccessManager.NotOwner.selector, manager);

        vm.startPrank(manager);
        vm.expectRevert(denied);
        vault.setBudget(value, proof, true);
        vm.expectRevert(denied);
        vault.withdrawTreasury(value, proof);
        vm.expectRevert(denied);
        vault.fundTreasury(value, proof);
        vm.expectRevert(denied);
        vault.refreshTreasuryAccess();
        vm.expectRevert(denied);
        vault.addContributors(team);
        vm.expectRevert(denied);
        vault.deactivateContributor(alice);
        vm.expectRevert(denied);
        vault.setManager(outsider, true);
        vm.expectRevert(denied);
        vault.transferOwnership(manager);
        vm.stopPrank();
    }

    function test_removedManagerIsLockedOut() public {
        uint256 id = _submitPair(1, 1);
        vm.prank(owner);
        vault.setManager(manager, false);
        vm.prank(manager);
        vm.expectRevert(abi.encodeWithSelector(PayrollAccessManager.NotManager.selector, manager));
        vault.executeBatch(id);
    }

    function test_managerListFollowsEveryChange() public {
        assertEq(vault.managers().length, 1);
        assertEq(vault.managers()[0], manager);
        vm.startPrank(owner);
        vault.setManager(outsider, true);
        vault.setManager(outsider, true);
        assertEq(vault.managers().length, 2);
        vault.setManager(manager, false);
        assertEq(vault.managers().length, 1);
        assertEq(vault.managers()[0], outsider);
        vault.transferOwnership(outsider);
        vm.stopPrank();
        // A manager who becomes the owner is no longer listed, and can still act as one.
        vm.prank(outsider);
        vault.acceptOwnership();
        assertEq(vault.managers().length, 0);
        assertTrue(vault.isManager(outsider));
        assertFalse(vault.isManager(owner));
    }

    function test_ownershipTransferNeedsAcceptance() public {
        vm.prank(owner);
        vault.transferOwnership(outsider);
        assertEq(vault.owner(), owner);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(PayrollAccessManager.NotPendingOwner.selector, alice));
        vault.acceptOwnership();
        vm.prank(outsider);
        vault.acceptOwnership();
        assertEq(vault.owner(), outsider);
    }

    // --- Encrypted input verification --------------------------------------------------------------

    function test_inputEncryptedForSomeoneElse_reverts() public {
        address[] memory team = new address[](1);
        team[0] = alice;
        (externalEuint64[] memory handles, bytes memory proof) = _encryptAmounts(new uint64[](1), outsider);
        vm.prank(manager);
        vm.expectRevert();
        vault.submitBatch(team, handles, proof);
    }

    function test_existingHandleWithoutProof_reverts() public {
        uint256 id = _submitPair(1 * USD, 1 * USD);
        address[] memory team = new address[](1);
        team[0] = alice;
        externalEuint64[] memory handles = new externalEuint64[](1);
        handles[0] = externalEuint64.wrap(euint64.unwrap(vault.getPayment(id, alice).amount));
        vm.prank(manager);
        vm.expectRevert(ConfidentialPayrollVault.MissingInputProof.selector);
        vault.submitBatch(team, handles, "");
    }

    // --- Batch validation --------------------------------------------------------------------------

    function test_rejectsMalformedBatches() public {
        address[] memory team = new address[](2);
        (team[0], team[1]) = (alice, alice);
        (externalEuint64[] memory two, bytes memory proof) = _encryptAmounts(new uint64[](2), manager);

        vm.startPrank(manager);
        vm.expectRevert(abi.encodeWithSelector(ConfidentialPayrollVault.DuplicateContributor.selector, alice));
        vault.submitBatch(team, two, proof);

        team[1] = outsider;
        vm.expectRevert(
            abi.encodeWithSelector(ConfidentialPayrollVault.InactiveContributor.selector, outsider)
        );
        vault.submitBatch(team, two, proof);

        vm.expectRevert(ConfidentialPayrollVault.LengthMismatch.selector);
        vault.submitBatch(new address[](1), two, proof);

        vm.expectRevert(abi.encodeWithSelector(ConfidentialPayrollVault.InvalidBatchSize.selector, 0));
        vault.submitBatch(new address[](0), new externalEuint64[](0), proof);

        vm.expectRevert(abi.encodeWithSelector(ConfidentialPayrollVault.InvalidBatchSize.selector, 17));
        vault.submitBatch(new address[](17), new externalEuint64[](17), proof);
        vm.stopPrank();
    }

    function test_deactivatedContributorCannotBeAddedToABatch() public {
        vm.prank(owner);
        vault.deactivateContributor(bob);
        address[] memory team = new address[](1);
        team[0] = bob;
        (externalEuint64[] memory handles, bytes memory proof) = _encryptAmounts(new uint64[](1), manager);
        vm.prank(manager);
        vm.expectRevert(abi.encodeWithSelector(ConfidentialPayrollVault.InactiveContributor.selector, bob));
        vault.submitBatch(team, handles, proof);

        vm.prank(owner);
        vault.addContributors(team);
        assertTrue(vault.isActiveContributor(bob));
        (address[] memory accounts,) = vault.roster();
        assertEq(accounts.length, 2, "reactivation adds no second entry");
    }

    // --- Replay and state machine ------------------------------------------------------------------

    function test_batchPaysOnlyOnce() public {
        uint256 id = _submitPair(1_000 * USD, 1_000 * USD);
        _execute(id);
        bytes memory closed = abi.encodeWithSelector(
            ConfidentialPayrollVault.BatchNotPending.selector,
            id,
            ConfidentialPayrollVault.BatchStatus.Executed
        );
        vm.startPrank(manager);
        vm.expectRevert(closed);
        vault.executeBatch(id);
        vm.expectRevert(closed);
        vault.cancelBatch(id);
        vm.expectRevert(closed);
        vault.reevaluateBatch(id);
        vm.stopPrank();
        assertEq(_balance(alice), 1_000 * USD);
    }

    function test_cancelledBatchCannotBePaid() public {
        uint256 id = _submitPair(1_000 * USD, 1_000 * USD);
        vm.startPrank(manager);
        vault.cancelBatch(id);
        vm.expectRevert(
            abi.encodeWithSelector(
                ConfidentialPayrollVault.BatchNotPending.selector,
                id,
                ConfidentialPayrollVault.BatchStatus.Cancelled
            )
        );
        vault.executeBatch(id);
        vm.stopPrank();
    }

    function test_unknownBatch_reverts() public {
        vm.prank(manager);
        vm.expectRevert(abi.encodeWithSelector(ConfidentialPayrollVault.UnknownBatch.selector, 7));
        vault.executeBatch(7);
    }

    /// @dev Bob is blocked by the token. Alice is not paid either, and the batch can still be retried.
    function test_failedTransferRevertsTheWholeBatch_thenRecovers() public {
        uint256 id = _submitPair(1_000 * USD, 2_000 * USD);
        cusdc.setBlocked(bob, true);
        vm.prank(manager);
        vm.expectRevert(abi.encodeWithSelector(MockConfidentialUSDC.Blocked.selector, bob));
        vault.executeBatch(id);
        assertEq(uint8(vault.getBatch(id).status), uint8(ConfidentialPayrollVault.BatchStatus.Pending));
        assertEq(vault.paidBatchesOf(alice).length, 0);

        cusdc.setBlocked(bob, false);
        _execute(id);
        assertEq(_balance(alice), 1_000 * USD);
        assertEq(_balance(bob), 2_000 * USD);
    }

    function test_reentrantTokenCannotPayTwice() public {
        ReentrantToken evil = new ReentrantToken();
        VeilPayFactory evilFactory = new VeilPayFactory(IERC7984(address(evil)));
        address[] memory team = new address[](1);
        team[0] = alice;
        vm.startPrank(owner);
        vault = ConfidentialPayrollVault(evilFactory.createOrganization());
        vault.addContributors(team);
        vault.setManager(address(evil), true);
        vm.stopPrank();
        _setBudget(100, true);
        uint256 first = _submit(team, new uint64[](1), owner);
        uint256 second = _submit(team, new uint64[](1), owner);

        evil.arm(address(vault), abi.encodeCall(vault.executeBatch, (second)));
        vm.prank(owner);
        vault.executeBatch(first);
        assertFalse(evil.succeeded());
        assertEq(uint8(vault.getBatch(second).status), uint8(ConfidentialPayrollVault.BatchStatus.Pending));
    }

    // --- Treasury ----------------------------------------------------------------------------------

    function test_withdrawReturnsFundsToTheOwner() public {
        (externalEuint64 value, bytes memory proof) = encryptUint64(20_000 * USD, address(vault), owner);
        vm.prank(owner);
        vault.withdrawTreasury(value, proof);
        assertEq(_balance(owner), 20_000 * USD);
        assertEq(decrypt(vault.encryptedTreasury(), address(vault), ownerKey), 30_000 * USD);
    }

    function test_overdrawnFundingMovesZero() public {
        (externalEuint64 value, bytes memory proof) = encryptUint64(1 * USD, address(vault), owner);
        vm.prank(owner);
        vault.fundTreasury(value, proof); // the owner's confidential balance is empty by now
        assertEq(_balance(address(vault)), 50_000 * USD);
    }

    function test_directDepositNeedsRefreshToBeReadable() public {
        usdc.mint(address(this), 5 * USD);
        usdc.approve(address(cusdc), 5 * USD);
        cusdc.wrap(address(vault), 5 * USD);
        vm.prank(owner);
        vault.refreshTreasuryAccess();
        assertEq(decrypt(vault.encryptedTreasury(), address(vault), ownerKey), 50_005 * USD);
    }

    // --- Factory -----------------------------------------------------------------------------------

    function test_factoryIndexesMembership() public view {
        assertEq(factory.workspacesOf(owner)[0], address(vault));
        assertEq(factory.workspacesOf(manager)[0], address(vault));
        assertEq(factory.employersOf(alice)[0], address(vault));
        assertEq(factory.workspacesOf(alice).length, 0);
    }

    function test_onlyVaultsWriteTheIndex() public {
        vm.expectRevert(abi.encodeWithSelector(VeilPayFactory.NotVault.selector, address(this)));
        factory.linkEmployment(alice);
        vm.expectRevert(abi.encodeWithSelector(VeilPayFactory.NotVault.selector, address(this)));
        factory.linkWorkspace(alice);
    }

    function test_vaultsCannotBeInitializedTwice() public {
        vm.expectRevert(Initializable.InvalidInitialization.selector);
        vault.initialize(outsider, IERC7984(address(cusdc)), IVeilPayRegistry(address(factory)));
        ConfidentialPayrollVault implementation = ConfidentialPayrollVault(factory.vaultImplementation());
        vm.expectRevert(Initializable.InvalidInitialization.selector);
        implementation.initialize(outsider, IERC7984(address(cusdc)), IVeilPayRegistry(address(factory)));
    }

    function test_factoryRejectsPlainERC20() public {
        vm.expectRevert();
        new VeilPayFactory(IERC7984(address(usdc)));
    }

    function test_organizationsAreIsolated() public {
        ConfidentialPayrollVault first = vault;
        _organization();
        assertTrue(address(first) != address(vault));
        assertEq(vault.budgetCycle(), 0);
        assertEq(_balance(address(first)), 50_000 * USD);
        assertEq(factory.organizationCount(), 2);
    }

    // --- Protocol limits ---------------------------------------------------------------------------

    function test_largestBatchFitsTheHCULimits() public {
        uint256 size = vault.MAX_BATCH_SIZE();
        address[] memory team = new address[](size);
        uint64[] memory amounts = new uint64[](size);
        for (uint256 i = 0; i < size; ++i) {
            team[i] = address(uint160(0x1000 + i));
            amounts[i] = 100 * USD;
        }
        vm.prank(owner);
        vault.addContributors(team);

        (externalEuint64[] memory handles, bytes memory proof) = _encryptAmounts(amounts, manager);
        resetHCU();
        vm.prank(manager);
        uint256 id = vault.submitBatch(team, handles, proof);
        FhevmHCUMeter memory submitted = lastHCU();
        emit log_named_uint("submit  HCU", submitted.transaction);
        emit log_named_uint("submit  depth", submitted.maxHandle);
        assertLt(submitted.transaction, 20_000_000);
        assertLt(submitted.maxHandle, 5_000_000);

        resetHCU();
        _execute(id);
        FhevmHCUMeter memory executed = lastHCU();
        emit log_named_uint("execute HCU", executed.transaction);
        emit log_named_uint("execute depth", executed.maxHandle);
        assertLt(executed.transaction, 20_000_000);
        assertLt(executed.maxHandle, 5_000_000);
        assertEq(_balance(team[size - 1]), 100 * USD);
    }
}
