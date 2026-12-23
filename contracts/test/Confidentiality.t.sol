// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {ebool, euint64, euint128} from "encrypted-types/EncryptedTypes.sol";
import {Vm} from "forge-std/Vm.sol";
import {ConfidentialPayrollVault} from "../src/ConfidentialPayrollVault.sol";
import {VeilPayBase} from "./VeilPayBase.sol";

/// @notice Who can decrypt what. Uses `decrypt`, which performs the same ACL checks as the real KMS.
contract ConfidentialityTest is VeilPayBase {
    uint256 internal batchId;

    function setUp() public override {
        super.setUp();
        _fund(50_000 * USD);
        _setBudget(10_000 * USD, true);
        batchId = _submitPair(4_200 * USD, 3_100 * USD);
    }

    // `decrypt` reverts without permission. External wrappers make that observable with try/catch.
    function read64(euint64 handle, address source, uint256 key) external returns (uint64) {
        return decrypt(handle, source, key);
    }

    function read128(euint128 handle, address source, uint256 key) external returns (uint128) {
        return decrypt(handle, source, key);
    }

    function readBool(ebool handle, address source, uint256 key) external returns (bool) {
        return decrypt(handle, source, key);
    }

    function _can64(euint64 handle, uint256 key) internal returns (bool) {
        try this.read64(handle, address(vault), key) returns (uint64) {
            return true;
        } catch {
            return false;
        }
    }

    function _can128(euint128 handle, uint256 key) internal returns (bool) {
        try this.read128(handle, address(vault), key) returns (uint128) {
            return true;
        } catch {
            return false;
        }
    }

    function _canBool(ebool handle, uint256 key) internal returns (bool) {
        try this.readBool(handle, address(vault), key) returns (bool) {
            return true;
        } catch {
            return false;
        }
    }

    function test_limitSpentAndTreasury_ownerOnly() public {
        _execute(batchId);
        euint64 limit = vault.encryptedLimit();
        euint128 spent = vault.encryptedSpent();
        euint64 treasury = vault.encryptedTreasury();

        assertEq(decrypt(limit, address(vault), ownerKey), 10_000 * USD);
        assertEq(decrypt(spent, address(vault), ownerKey), 7_300 * USD);
        assertEq(decrypt(treasury, address(vault), ownerKey), 42_700 * USD);

        uint256[4] memory others = [managerKey, aliceKey, bobKey, outsiderKey];
        for (uint256 i = 0; i < others.length; ++i) {
            assertFalse(_can64(limit, others[i]), "limit");
            assertFalse(_can128(spent, others[i]), "spent");
            assertFalse(_can64(treasury, others[i]), "treasury");
        }
    }

    function test_verdictAndTotal_ownerAndManagerOnly() public {
        ConfidentialPayrollVault.Batch memory batch = vault.getBatch(batchId);
        assertTrue(decrypt(batch.verdict.approved, address(vault), managerKey));
        assertTrue(decrypt(batch.verdict.approved, address(vault), ownerKey));
        assertEq(decrypt(batch.total, address(vault), ownerKey), 7_300 * USD);

        uint256[3] memory others = [aliceKey, bobKey, outsiderKey];
        for (uint256 i = 0; i < others.length; ++i) {
            assertFalse(_canBool(batch.verdict.approved, others[i]));
            assertFalse(_canBool(batch.verdict.withinBudget, others[i]));
            assertFalse(_canBool(batch.verdict.funded, others[i]));
            assertFalse(_can128(batch.total, others[i]));
        }
    }

    function test_contributorReadsOwnPayment_andNobodyElses() public {
        _execute(batchId);
        euint64 toAlice = vault.getPayment(batchId, alice).paid;
        euint64 toBob = vault.getPayment(batchId, bob).paid;

        assertEq(decrypt(toAlice, address(vault), aliceKey), 4_200 * USD);
        assertEq(decrypt(toBob, address(vault), bobKey), 3_100 * USD);

        assertFalse(_can64(toBob, aliceKey), "alice reads bob");
        assertFalse(_can64(toAlice, bobKey), "bob reads alice");
        assertFalse(_can64(toAlice, outsiderKey), "outsider reads alice");
    }

    function test_contributorBalance_isPrivateOnTheTokenToo() public {
        _execute(batchId);
        euint64 balance = cusdc.confidentialBalanceOf(alice);
        assertEq(decrypt(balance, address(cusdc), aliceKey), 4_200 * USD);
        uint256[4] memory others = [ownerKey, managerKey, bobKey, outsiderKey];
        for (uint256 i = 0; i < others.length; ++i) {
            try this.read64(balance, address(cusdc), others[i]) {
                fail();
            } catch {}
        }
    }

    /// @dev Contributors learn an amount when they are paid, not while a manager is still drafting.
    function test_pendingAmount_isHiddenFromTheContributor() public {
        euint64 pending = vault.getPayment(batchId, alice).amount;
        assertFalse(_can64(pending, aliceKey));
        assertTrue(_can64(pending, managerKey));
        assertTrue(_can64(pending, ownerKey));
    }

    function test_aManagerCannotReadAnotherManagersBatch() public {
        (address second, uint256 secondKey) = makeAddrAndKey("second manager");
        vm.prank(owner);
        vault.setManager(second, true);
        assertFalse(_can128(vault.getBatch(batchId).total, secondKey));
        assertFalse(_can64(vault.getPayment(batchId, alice).amount, secondKey));
    }

    function test_nothingIsEverPubliclyDecryptable() public {
        _execute(batchId);
        ConfidentialPayrollVault.Batch memory batch = vault.getBatch(batchId);
        bytes32[8] memory handles = [
            euint64.unwrap(vault.encryptedLimit()),
            euint128.unwrap(vault.encryptedSpent()),
            euint64.unwrap(vault.encryptedTreasury()),
            euint128.unwrap(batch.total),
            ebool.unwrap(batch.verdict.approved),
            euint64.unwrap(vault.getPayment(batchId, alice).amount),
            euint64.unwrap(vault.getPayment(batchId, alice).paid),
            euint64.unwrap(cusdc.confidentialBalanceOf(alice))
        ];
        for (uint256 i = 0; i < handles.length; ++i) {
            try this.readPublic(euint64.wrap(handles[i])) {
                fail();
            } catch {}
        }
    }

    function readPublic(euint64 handle) external returns (uint64) {
        return decryptPublic(handle);
    }

    /// @dev Scans the logs of a full payroll for any 32-byte word equal to a confidential value.
    function test_eventsCarryNoAmounts() public {
        vm.recordLogs();
        uint256 id = _submitPair(1_111 * USD, 2_222 * USD);
        _execute(id);
        Vm.Log[] memory logs = vm.getRecordedLogs();

        uint256[4] memory secrets =
            [uint256(1_111 * USD), uint256(2_222 * USD), uint256(3_333 * USD), uint256(10_000 * USD)];
        for (uint256 i = 0; i < logs.length; ++i) {
            // Only our contracts and the token. The cleartext FHEVM stack is test scaffolding.
            if (logs[i].emitter != address(vault) && logs[i].emitter != address(cusdc)) continue;
            for (uint256 s = 0; s < secrets.length; ++s) {
                for (uint256 t = 0; t < logs[i].topics.length; ++t) {
                    assertTrue(uint256(logs[i].topics[t]) != secrets[s], "amount in topic");
                }
                for (uint256 w = 0; w + 32 <= logs[i].data.length; w += 32) {
                    assertTrue(uint256(_word(logs[i].data, w)) != secrets[s], "amount in data");
                }
            }
        }
    }

    function test_newOwner_readsCurrentState_oldOwnerLosesFutureState() public {
        vm.prank(owner);
        vault.transferOwnership(outsider);
        vm.prank(outsider);
        vault.acceptOwnership();

        assertEq(decrypt(vault.encryptedLimit(), address(vault), outsiderKey), 10_000 * USD);
        assertEq(decrypt(vault.encryptedTreasury(), address(vault), outsiderKey), 50_000 * USD);

        _execute(batchId);
        assertFalse(_can128(vault.encryptedSpent(), ownerKey));
        assertFalse(_can64(vault.encryptedTreasury(), ownerKey));
        assertTrue(_can128(vault.encryptedSpent(), outsiderKey));
    }

    function _word(bytes memory data, uint256 offset) private pure returns (bytes32 word) {
        assembly {
            word := mload(add(add(data, 32), offset))
        }
    }
}
