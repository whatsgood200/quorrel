// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {BountyBoard} from "../src/BountyBoard.sol";

/// @notice Funds the two demo jobs shown on the site's bounty board (0.01 and 0.005 test ETH).
///   BOARD=0x... forge script script/PostJobs.s.sol --rpc-url base_sepolia --account quorrel-deployer --sender 0x<deployer> --broadcast
contract PostJobs is Script {
    function run() external {
        BountyBoard board = BountyBoard(vm.envAddress("BOARD"));
        require(block.chainid == 84532, "PostJobs: not Base Sepolia");
        vm.startBroadcast();
        uint256 a = board.postJob{value: 0.01 ether}("Reconcile 40 supplier invoices for October");
        uint256 b = board.postJob{value: 0.005 ether}("Draft shipping quotes for 12 parcels");
        vm.stopBroadcast();
        console2.log("jobs", a, b);
    }
}
