// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Script, console} from "forge-std/Script.sol";
import {VeilPayFactory} from "../src/VeilPayFactory.sol";
import {IncomeProof} from "../src/IncomeProof.sol";

/// @notice Adds the income proof next to a factory that is already live. Changes nothing that exists.
contract DeployIncomeProof is Script {
    address internal constant CUSDC_MOCK = 0xbD875FBC6048461f703691793049Da082CeF9e78;

    function run(VeilPayFactory factory) external returns (IncomeProof income) {
        require(block.chainid == 97, "BNB testnet only");
        require(address(factory.token()) == CUSDC_MOCK, "not the VEILPAY factory");

        vm.startBroadcast();
        income = new IncomeProof(factory);
        vm.stopBroadcast();
        console.log("IncomeProof", address(income));
    }
}
