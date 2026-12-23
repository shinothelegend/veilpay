// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {TestFhevm, TypedValue, EncryptedInput} from "@fhevm/forge/TestFhevm.sol";
import {externalEuint64} from "encrypted-types/EncryptedTypes.sol";
import {IERC7984} from "@openzeppelin/confidential-contracts/interfaces/IERC7984.sol";
import {ConfidentialPayrollVault} from "../src/ConfidentialPayrollVault.sol";
import {VeilPayFactory} from "../src/VeilPayFactory.sol";
import {MockUSDC, MockConfidentialUSDC} from "./mocks/MockTokens.sol";

abstract contract VeilPayBase is TestFhevm {
    uint64 internal constant USD = 1e6;

    MockUSDC internal usdc;
    MockConfidentialUSDC internal cusdc;
    VeilPayFactory internal factory;
    ConfidentialPayrollVault internal vault;

    address internal owner;
    uint256 internal ownerKey;
    address internal manager;
    uint256 internal managerKey;
    address internal alice;
    uint256 internal aliceKey;
    address internal bob;
    uint256 internal bobKey;
    address internal outsider;
    uint256 internal outsiderKey;

    function setUp() public virtual override {
        super.setUp();
        _accounts();
        usdc = new MockUSDC();
        cusdc = new MockConfidentialUSDC(usdc);
        factory = new VeilPayFactory(IERC7984(address(cusdc)));
        _organization();
    }

    function _accounts() internal {
        (owner, ownerKey) = makeAddrAndKey("owner");
        (manager, managerKey) = makeAddrAndKey("manager");
        (alice, aliceKey) = makeAddrAndKey("alice");
        (bob, bobKey) = makeAddrAndKey("bob");
        (outsider, outsiderKey) = makeAddrAndKey("outsider");
    }

    function _organization() internal {
        address[] memory team = new address[](2);
        (team[0], team[1]) = (alice, bob);
        vm.startPrank(owner);
        vault = ConfidentialPayrollVault(factory.createOrganization());
        vault.setManager(manager, true);
        vault.addContributors(team);
        vm.stopPrank();
    }

    function _setBudget(uint64 limit, bool newCycle) internal {
        (externalEuint64 value, bytes memory proof) = encryptUint64(limit, address(vault), owner);
        vm.prank(owner);
        vault.setBudget(value, proof, newCycle);
    }

    function _fund(uint64 amount) internal {
        (externalEuint64 value, bytes memory proof) = encryptUint64(amount, address(vault), owner);
        vm.startPrank(owner);
        usdc.mint(owner, amount);
        usdc.approve(address(cusdc), amount);
        cusdc.wrap(owner, amount);
        cusdc.setOperator(address(vault), uint48(block.timestamp + 1 hours));
        vault.fundTreasury(value, proof);
        vm.stopPrank();
    }

    /// @dev One proof covers all amounts, exactly as the SDK does it.
    function _encryptAmounts(uint64[] memory amounts, address user)
        internal
        returns (externalEuint64[] memory handles, bytes memory proof)
    {
        TypedValue[] memory values = new TypedValue[](amounts.length);
        for (uint256 i = 0; i < amounts.length; ++i) {
            values[i] = tvUint64(amounts[i]);
        }
        EncryptedInput memory input = encryptValues(values, address(vault), user);
        handles = new externalEuint64[](amounts.length);
        for (uint256 i = 0; i < amounts.length; ++i) {
            handles[i] = input.externalEuint64At(i);
        }
        proof = input.inputProof();
    }

    function _submit(address[] memory team, uint64[] memory amounts, address from)
        internal
        returns (uint256)
    {
        (externalEuint64[] memory handles, bytes memory proof) = _encryptAmounts(amounts, from);
        vm.prank(from);
        return vault.submitBatch(team, handles, proof);
    }

    function _submitPair(uint64 toAlice, uint64 toBob) internal returns (uint256) {
        address[] memory team = new address[](2);
        (team[0], team[1]) = (alice, bob);
        uint64[] memory amounts = new uint64[](2);
        (amounts[0], amounts[1]) = (toAlice, toBob);
        return _submit(team, amounts, manager);
    }

    function _execute(uint256 batchId) internal {
        vm.prank(manager);
        vault.executeBatch(batchId);
    }

    /// @dev Clear value of a token balance, whatever the permissions. For checking arithmetic only.
    function _balance(address account) internal returns (uint64) {
        return plaintextOf(cusdc.confidentialBalanceOf(account));
    }
}
