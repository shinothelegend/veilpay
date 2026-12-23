// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Script, console} from "forge-std/Script.sol";
import {IERC7984} from "@openzeppelin/confidential-contracts/interfaces/IERC7984.sol";
import {VeilPayFactory} from "../src/VeilPayFactory.sol";

/// @notice Deploys the factory and, through it, the vault implementation.
/// @dev Refuses any chain other than BNB testnet, and any token that Zama's registry does not list as valid.
contract Deploy is Script {
    address internal constant CUSDC_MOCK = 0xbD875FBC6048461f703691793049Da082CeF9e78;
    address internal constant WRAPPER_REGISTRY = 0x84c5B9669b1BA109D31096c64AFEF1473Ac4Db43;

    function run() external returns (VeilPayFactory factory) {
        require(block.chainid == 97, "BNB testnet only");
        (bool ok, bytes memory data) = WRAPPER_REGISTRY.staticcall(
            abi.encodeWithSignature("isConfidentialTokenValid(address)", CUSDC_MOCK)
        );
        require(ok && abi.decode(data, (bool)), "token not in the Zama registry");

        vm.startBroadcast();
        factory = new VeilPayFactory(IERC7984(CUSDC_MOCK));
        vm.stopBroadcast();

        console.log("VeilPayFactory      ", address(factory));
        console.log("Vault implementation", factory.vaultImplementation());
    }
}
