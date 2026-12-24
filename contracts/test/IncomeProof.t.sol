// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {ebool, euint64, externalEuint64} from "encrypted-types/EncryptedTypes.sol";
import {FHE, IACL} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {ConfidentialPayrollVault} from "../src/ConfidentialPayrollVault.sol";
import {IncomeProof} from "../src/IncomeProof.sol";
import {VeilPayBase} from "./VeilPayBase.sol";

/// @notice Is a "yes" always true, and does the verifier learn nothing else?
contract IncomeProofTest is VeilPayBase {
    IncomeProof internal income;
    address internal landlord;
    uint256 internal landlordKey;

    function setUp() public override {
        super.setUp();
        income = new IncomeProof(factory);
        (landlord, landlordKey) = makeAddrAndKey("landlord");
        _fund(50_000 * USD);
        _setBudget(40_000 * USD, true);
        // Payrolls 0 to 2. Alice earns 4,000, 4,100 and 4,200.
        for (uint64 i = 0; i < 3; ++i) {
            _execute(_submitPair((4_000 + 100 * i) * USD, 3_000 * USD));
            vm.warp(block.timestamp + 30 days);
        }
    }

    function read64(euint64 handle, address source, uint256 key) external returns (uint64) {
        return decrypt(handle, source, key);
    }

    function readBool(ebool handle, address source, uint256 key) external returns (bool) {
        return decrypt(handle, source, key);
    }

    function _can64(euint64 handle, address source, uint256 key) internal returns (bool) {
        try this.read64(handle, source, key) returns (uint64) {
            return true;
        } catch {
            return false;
        }
    }

    function _canBool(ebool handle, uint256 key) internal returns (bool) {
        try this.readBool(handle, address(income), key) returns (bool) {
            return true;
        } catch {
            return false;
        }
    }

    /// @dev What the app does in the first transaction: one multicall to Zama's access list, from the person's wallet.
    function _share(address who, uint256[] memory ids) internal {
        IACL acl = IACL(ZamaConfig.getCoprocessorConfig().ACLAddress);
        bytes[] memory calls = new bytes[](ids.length);
        for (uint256 i = 0; i < ids.length; ++i) {
            bytes32 handle = euint64.unwrap(vault.getPayment(ids[i], who).paid);
            calls[i] = abi.encodeCall(IACL.allow, (handle, address(income)));
        }
        vm.prank(who);
        acl.multicall(calls);
    }

    function _ids(uint256 count) internal pure returns (uint256[] memory ids) {
        ids = new uint256[](count);
        for (uint256 i = 0; i < count; ++i) {
            ids[i] = i;
        }
    }

    function _prove(address who, uint256[] memory ids, uint64 minimum)
        internal
        returns (IncomeProof.Proof memory)
    {
        (externalEuint64 value, bytes memory proof) = encryptUint64(minimum, address(income), who);
        vm.prank(who);
        return income.getProof(income.prove(address(vault), ids, value, proof, landlord));
    }

    function test_theBoundIsExact() public {
        _share(alice, _ids(3));
        assertTrue(decrypt(_prove(alice, _ids(3), 12_300 * USD).holds, address(income), landlordKey));
        assertFalse(decrypt(_prove(alice, _ids(3), 12_300 * USD + 1).holds, address(income), landlordKey));
    }

    function test_onePayrollIsEnough() public {
        _share(alice, _ids(1));
        IncomeProof.Proof memory p = _prove(alice, _ids(1), 3_500 * USD);
        assertTrue(decrypt(p.holds, address(income), landlordKey));
        assertEq(p.payrolls, 1);
        assertEq(p.from, p.until);
    }

    function test_verifierReadsTheMinimumAndTheAnswer_andNoPayment() public {
        _share(alice, _ids(3));
        IncomeProof.Proof memory p = _prove(alice, _ids(3), 12_000 * USD);
        assertEq(decrypt(p.minimum, address(income), landlordKey), 12_000 * USD);
        assertTrue(_canBool(p.holds, landlordKey));
        for (uint256 i = 0; i < 3; ++i) {
            euint64 paid = vault.getPayment(i, alice).paid;
            assertFalse(_can64(paid, address(vault), landlordKey));
            assertFalse(_can64(paid, address(income), landlordKey));
        }
    }

    function test_nobodyElseReadsAProof_notEvenTheEmployer() public {
        _share(alice, _ids(3));
        IncomeProof.Proof memory p = _prove(alice, _ids(3), 12_000 * USD);
        uint256[4] memory keys = [ownerKey, managerKey, bobKey, outsiderKey];
        for (uint256 i = 0; i < keys.length; ++i) {
            assertFalse(_canBool(p.holds, keys[i]));
            assertFalse(_can64(p.minimum, address(income), keys[i]));
        }
    }

    function test_aRejectedPayrollCountsAsZero() public {
        _setBudget(1 * USD, true);
        uint256 rejected = _submitPair(9_000 * USD, 1);
        _execute(rejected);
        uint256[] memory ids = new uint256[](1);
        ids[0] = rejected;
        _share(alice, ids);
        assertFalse(decrypt(_prove(alice, ids, 1).holds, address(income), landlordKey));
    }

    function test_countingAPayslipTwice_reverts() public {
        _share(alice, _ids(1));
        uint256[] memory twice = new uint256[](2);
        (externalEuint64 value, bytes memory proof) = encryptUint64(1, address(income), alice);
        vm.expectRevert(IncomeProof.PayrollsNotAscending.selector);
        vm.prank(alice);
        income.prove(address(vault), twice, value, proof, landlord);
    }

    function test_someoneElsesPayslips_revert() public {
        _share(alice, _ids(1));
        (externalEuint64 value, bytes memory proof) = encryptUint64(1, address(income), outsider);
        vm.expectRevert(
            abi.encodeWithSelector(ConfidentialPayrollVault.InvalidContributor.selector, outsider)
        );
        vm.prank(outsider);
        income.prove(address(vault), _ids(1), value, proof, landlord);
    }

    function test_unpaidPayroll_reverts() public {
        uint256[] memory ids = new uint256[](1);
        ids[0] = _submitPair(1 * USD, 1 * USD);
        (externalEuint64 value, bytes memory proof) = encryptUint64(1, address(income), alice);
        vm.expectRevert(abi.encodeWithSelector(IncomeProof.PayrollNotPaid.selector, ids[0]));
        vm.prank(alice);
        income.prove(address(vault), ids, value, proof, landlord);
    }

    function test_withoutSharingFirst_reverts() public {
        (externalEuint64 value, bytes memory proof) = encryptUint64(1, address(income), alice);
        vm.expectRevert();
        vm.prank(alice);
        income.prove(address(vault), _ids(1), value, proof, landlord);
    }

    /// @dev A look-alike contract could claim any payment. Bob cannot use Alice's shared payslips through one.
    function test_aVaultTheFactoryDidNotMake_reverts() public {
        (externalEuint64 value, bytes memory proof) = encryptUint64(1, address(income), alice);
        vm.expectRevert(abi.encodeWithSelector(IncomeProof.NotVault.selector, address(this)));
        vm.prank(alice);
        income.prove(address(this), _ids(1), value, proof, landlord);
    }

    function test_badArguments_revert() public {
        (externalEuint64 value, bytes memory proof) = encryptUint64(1, address(income), alice);
        vm.startPrank(alice);
        vm.expectRevert(abi.encodeWithSelector(IncomeProof.InvalidVerifier.selector, address(0)));
        income.prove(address(vault), _ids(1), value, proof, address(0));
        vm.expectRevert(abi.encodeWithSelector(IncomeProof.InvalidVerifier.selector, alice));
        income.prove(address(vault), _ids(1), value, proof, alice);
        vm.expectRevert(abi.encodeWithSelector(IncomeProof.InvalidPayrollCount.selector, 0));
        income.prove(address(vault), _ids(0), value, proof, landlord);
        vm.expectRevert(abi.encodeWithSelector(IncomeProof.InvalidPayrollCount.selector, 17));
        income.prove(address(vault), _ids(17), value, proof, landlord);
        vm.expectRevert(IncomeProof.MissingInputProof.selector);
        income.prove(address(vault), _ids(1), value, "", landlord);
        vm.stopPrank();
        vm.expectRevert(abi.encodeWithSelector(IncomeProof.UnknownProof.selector, 0));
        income.getProof(0);
    }

    function test_sixteenPayrolls_fitInOneProof() public {
        for (uint64 i = 3; i < 16; ++i) {
            _execute(_submitPair(100 * USD, 1 * USD));
        }
        _share(alice, _ids(16));
        IncomeProof.Proof memory p = _prove(alice, _ids(16), 13_600 * USD);
        assertTrue(decrypt(p.holds, address(income), landlordKey));
        assertEq(income.proofsBy(alice).length, 1);
        assertEq(income.proofsFor(landlord).length, 1);
    }
}
