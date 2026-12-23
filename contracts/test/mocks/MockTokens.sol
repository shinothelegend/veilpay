// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {IERC20} from "@openzeppelin/contracts/interfaces/IERC20.sol";
import {ERC7984} from "@openzeppelin/confidential-contracts/token/ERC7984/ERC7984.sol";
import {
    ERC7984ERC20Wrapper
} from "@openzeppelin/confidential-contracts/token/ERC7984/extensions/ERC7984ERC20Wrapper.sol";
import {FHE, euint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

contract MockUSDC is ERC20("USD Coin (Mock)", "USDCMock") {
    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}

/// @dev OpenZeppelin's wrapper plus the blocklist that the deployed cUSDCMock also has.
contract MockConfidentialUSDC is ERC7984ERC20Wrapper {
    mapping(address => bool) public isBlocked;

    error Blocked(address account);

    constructor(IERC20 underlying_)
        ERC7984("Confidential USDC", "cUSDC", "")
        ERC7984ERC20Wrapper(underlying_)
    {
        FHE.setCoprocessor(ZamaConfig.getCoprocessorConfig());
    }

    function setBlocked(address account, bool blocked) external {
        isBlocked[account] = blocked;
    }

    function _update(address from, address to, euint64 amount) internal override returns (euint64) {
        require(!isBlocked[to], Blocked(to));
        return super._update(from, to, amount);
    }
}

/// @dev Tries to pay the same batch twice from inside the token call.
contract ReentrantToken {
    address public vault;
    bytes public attack;
    bool public succeeded;

    function supportsInterface(bytes4) external pure returns (bool) {
        return true;
    }

    function arm(address vault_, bytes calldata attack_) external {
        vault = vault_;
        attack = attack_;
    }

    function confidentialBalanceOf(address) external pure returns (euint64) {
        return euint64.wrap(0);
    }

    function confidentialTransfer(address, euint64 amount) external returns (euint64) {
        (succeeded,) = vault.call(attack);
        return amount;
    }
}
