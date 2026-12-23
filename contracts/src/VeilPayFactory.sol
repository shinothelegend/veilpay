// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IERC7984} from "@openzeppelin/confidential-contracts/interfaces/IERC7984.sol";
import {Clones} from "@openzeppelin/contracts/proxy/Clones.sol";
import {ConfidentialPayrollVault} from "./ConfidentialPayrollVault.sol";
import {IVeilPayRegistry} from "./IVeilPayRegistry.sol";

/// @title VeilPayFactory
/// @notice Deploys one isolated vault per organization and indexes who is involved in which vault.
/// @dev Custody is never pooled: a problem in one organization cannot touch another one's treasury. The factory has
/// no admin and no power over the vaults, which are immutable clones.
///
/// The index only repeats what vault events already publish. It exists so that an app can find a user's vaults with
/// one call, instead of scanning logs or trusting an indexer.
contract VeilPayFactory is IVeilPayRegistry {
    address public immutable vaultImplementation;
    IERC7984 public immutable token;

    address[] private _vaults;
    mapping(address vault => bool) public isVault;
    mapping(address account => address[] vaults) private _workspacesOf;
    mapping(address account => address[] vaults) private _employersOf;
    mapping(address vault => mapping(address account => bool)) private _workspaceLinked;
    mapping(address vault => mapping(address account => bool)) private _employmentLinked;

    event OrganizationCreated(address indexed vault, address indexed owner);

    error NotVault(address caller);
    error InvalidToken(address token);

    modifier onlyVault() {
        require(isVault[msg.sender], NotVault(msg.sender));
        _;
    }

    constructor(IERC7984 token_) {
        // ERC-7984 interface id. Rejects a plain ERC-20, which would silently make payroll public.
        require(token_.supportsInterface(type(IERC7984).interfaceId), InvalidToken(address(token_)));
        token = token_;
        vaultImplementation = address(new ConfidentialPayrollVault());
    }

    function createOrganization() external returns (address vault) {
        vault = Clones.clone(vaultImplementation);
        isVault[vault] = true;
        _vaults.push(vault);
        _link(_workspacesOf, _workspaceLinked, vault, msg.sender);
        emit OrganizationCreated(vault, msg.sender);
        ConfidentialPayrollVault(vault).initialize(msg.sender, token, this);
    }

    function linkWorkspace(address account) external onlyVault {
        _link(_workspacesOf, _workspaceLinked, msg.sender, account);
    }

    function linkEmployment(address contributor) external onlyVault {
        _link(_employersOf, _employmentLinked, msg.sender, contributor);
    }

    /// @notice Vaults where `account` is or was the owner or a manager. Check the current role on the vault.
    function workspacesOf(address account) external view returns (address[] memory) {
        return _workspacesOf[account];
    }

    /// @notice Vaults that ever listed `account` as a contributor.
    /// @dev Anyone can create an organization and list any address, so treat an entry as a claim by that vault.
    function employersOf(address account) external view returns (address[] memory) {
        return _employersOf[account];
    }

    function organizationCount() external view returns (uint256) {
        return _vaults.length;
    }

    function organizationAt(uint256 index) external view returns (address) {
        return _vaults[index];
    }

    function _link(
        mapping(address => address[]) storage index,
        mapping(address => mapping(address => bool)) storage linked,
        address vault,
        address account
    ) private {
        if (linked[vault][account]) return;
        linked[vault][account] = true;
        index[account].push(vault);
    }
}
