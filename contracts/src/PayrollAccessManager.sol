// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {EnumerableSet} from "@openzeppelin/contracts/utils/structs/EnumerableSet.sol";

/// @title PayrollAccessManager
/// @notice Plaintext role management for one payroll organization.
/// @dev Roles are deliberately public: they decide who may call what. Who may *decrypt* what is a separate
/// question, answered by the FHEVM ACL grants made in {EncryptedBudgetGuard} and {ConfidentialPayrollVault}.
///
/// - The owner sets the encrypted limit, curates the roster, and controls the treasury.
/// - Managers prepare and execute payroll. They never receive decryption rights over the limit, the amount
///   spent, or the treasury balance.
abstract contract PayrollAccessManager {
    using EnumerableSet for EnumerableSet.AddressSet;

    address private _owner;
    address private _pendingOwner;
    EnumerableSet.AddressSet private _managers;

    event OwnershipTransferStarted(address indexed previousOwner, address indexed newOwner);
    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);
    event ManagerUpdated(address indexed account, bool enabled);

    error NotOwner(address caller);
    error NotManager(address caller);
    error NotPendingOwner(address caller);
    error InvalidAccount(address account);

    modifier onlyOwner() {
        require(msg.sender == _owner, NotOwner(msg.sender));
        _;
    }

    /// @dev The owner can always act as a manager, so a one-person team needs only one wallet.
    modifier onlyManager() {
        require(isManager(msg.sender), NotManager(msg.sender));
        _;
    }

    function owner() public view returns (address) {
        return _owner;
    }

    function pendingOwner() public view returns (address) {
        return _pendingOwner;
    }

    function isManager(address account) public view returns (bool) {
        return account != address(0) && (account == _owner || _managers.contains(account));
    }

    /// @notice Every manager besides the owner, so access can be reviewed from any device.
    function managers() external view returns (address[] memory) {
        return _managers.values();
    }

    function setManager(address account, bool enabled) external onlyOwner {
        require(account != address(0) && account != _owner, InvalidAccount(account));
        bool changed = enabled ? _managers.add(account) : _managers.remove(account);
        if (!changed) return;
        emit ManagerUpdated(account, enabled);
        if (enabled) _onWorkspaceAccess(account);
    }

    /// @notice Starts a two-step ownership transfer. Passing the zero address cancels a pending one.
    function transferOwnership(address newOwner) external onlyOwner {
        _pendingOwner = newOwner;
        emit OwnershipTransferStarted(_owner, newOwner);
    }

    /// @notice Completes the transfer. The new owner gains access to the current encrypted state.
    /// @dev FHEVM ACL grants cannot be revoked: the previous owner can still decrypt every handle it was
    /// granted before this call. It receives no access to handles created afterwards.
    function acceptOwnership() external {
        require(msg.sender == _pendingOwner, NotPendingOwner(msg.sender));
        address previous = _owner;
        delete _pendingOwner;
        _managers.remove(msg.sender);
        _owner = msg.sender;
        emit OwnershipTransferred(previous, msg.sender);
        _onWorkspaceAccess(msg.sender);
        _onOwnerChanged(msg.sender);
    }

    function _initOwner(address initialOwner) internal {
        require(initialOwner != address(0), InvalidAccount(initialOwner));
        _owner = initialOwner;
        emit OwnershipTransferred(address(0), initialOwner);
    }

    /// @dev Called when an account gains a workspace role.
    function _onWorkspaceAccess(address account) internal virtual;

    /// @dev Called after ownership moved, to re-grant decryption rights.
    function _onOwnerChanged(address newOwner) internal virtual;
}
