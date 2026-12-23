// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {FHE, ebool, euint64, euint128} from "@fhevm/solidity/lib/FHE.sol";

/// @title EncryptedBudgetGuard
/// @notice Checks an encrypted payroll total against an encrypted spending limit without decrypting either.
///
/// @dev Three design points:
///
/// 1. The verdict is an `ebool`. Nothing here branches on it, because Solidity cannot. The consumer multiplies it
///    into every payout with `FHE.select`, so a rejected batch pays an encrypted zero to everyone.
/// 2. Totals are `euint128`. FHE addition wraps silently, so a `euint64` sum of two crafted `euint64` amounts
///    could come out small and pass the limit. 2^64 amounts would be needed to wrap 128 bits.
/// 3. The limit covers a cycle, not a single batch. `_spent` accumulates only the batches that really settled.
abstract contract EncryptedBudgetGuard {
    struct Verdict {
        /// @dev total + spent this cycle <= limit
        ebool withinBudget;
        /// @dev total <= treasury balance
        ebool funded;
        /// @dev withinBudget AND funded
        ebool approved;
    }

    euint64 private _limit;
    euint128 private _spent;
    uint32 private _cycle;

    /// @dev Says that the limit changed, never by how much.
    event BudgetUpdated(uint32 indexed cycle);

    error BudgetNotSet();

    /// @notice Current budget cycle. Zero means that no limit was ever set.
    function budgetCycle() public view returns (uint32) {
        return _cycle;
    }

    /// @notice Encrypted spending limit of the current cycle. Only the owner can decrypt it.
    function encryptedLimit() public view returns (euint64) {
        return _limit;
    }

    /// @notice Encrypted amount settled in the current cycle. Only the owner can decrypt it.
    function encryptedSpent() public view returns (euint128) {
        return _spent;
    }

    /// @param startNewCycle Resets the spent counter. Forced for the very first limit.
    function _setLimit(euint64 limit, bool startNewCycle, address reader) internal {
        _limit = limit;
        FHE.allowThis(limit);
        FHE.allow(limit, reader);

        if (startNewCycle || _cycle == 0) {
            ++_cycle;
            _storeSpent(FHE.asEuint128(0), reader);
        }
        emit BudgetUpdated(_cycle);
    }

    /// @dev Overflow-safe encrypted total of `amounts`.
    function _aggregate(euint64[] memory amounts) internal returns (euint128) {
        euint128[] memory widened = new euint128[](amounts.length);
        for (uint256 i = 0; i < amounts.length; ++i) {
            widened[i] = FHE.asEuint128(amounts[i]);
        }
        return FHE.sum(widened);
    }

    function _evaluate(euint128 total, euint64 treasury) internal returns (Verdict memory verdict) {
        require(_cycle != 0, BudgetNotSet());
        verdict.withinBudget = FHE.le(FHE.add(_spent, total), FHE.asEuint128(_limit));
        verdict.funded = FHE.le(total, FHE.asEuint128(treasury));
        verdict.approved = FHE.and(verdict.withinBudget, verdict.funded);
    }

    /// @dev Adds `total` to the cycle's spending if, and only if, the encrypted verdict is true.
    function _consume(ebool approved, euint128 total, address reader) internal {
        _storeSpent(FHE.add(_spent, FHE.select(approved, total, FHE.asEuint128(0))), reader);
    }

    function _grantBudgetTo(address reader) internal {
        if (_cycle == 0) return;
        FHE.allow(_limit, reader);
        FHE.allow(_spent, reader);
    }

    function _storeSpent(euint128 spent, address reader) private {
        _spent = spent;
        FHE.allowThis(spent);
        FHE.allow(spent, reader);
    }
}
