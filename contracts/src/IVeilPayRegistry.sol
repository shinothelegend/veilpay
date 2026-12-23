// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @notice Lets a vault publish which accounts it involves, so an app finds them without an indexer.
interface IVeilPayRegistry {
    function linkWorkspace(address account) external;
    function linkEmployment(address contributor) external;
}
