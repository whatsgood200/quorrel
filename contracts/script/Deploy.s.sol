// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {QuorrelGate} from "../src/QuorrelGate.sol";
import {BountyBoard} from "../src/BountyBoard.sol";
import {IERC8004Identity, IERC8004Reputation} from "../src/interfaces/IERC8004.sol";

/// @notice Deploys QuorrelGate (bound to the official ERC-8004 registries and our validator) and the demo BountyBoard.
/// The deployer key never appears here: run with an encrypted Foundry keystore (see docs/deploy-contracts.md).
///
///   VALIDATOR_ADDRESS=0x... forge script script/Deploy.s.sol --rpc-url base_sepolia \
///     --account quorrel-deployer --sender 0x<deployer> --broadcast \
///     --verify --verifier blockscout --verifier-url https://base-sepolia.blockscout.com/api/
contract Deploy is Script {
    // ERC-8004 v2.0.0 on Base Sepolia (code checked 19 Nov 2026, docs/spikes.md).
    address constant IDENTITY = 0x8004A818BFB912233c491871b3d84c89A494BD9e;
    address constant REPUTATION = 0x8004B663056A597Dffe9eCcC1965A193B7388713;
    uint256 constant BASE_SEPOLIA = 84532;

    function run() external returns (QuorrelGate gate, BountyBoard board) {
        address validator = vm.envAddress("VALIDATOR_ADDRESS");
        // Wrong network or a validator equal to the deployer are both mistakes we refuse to broadcast.
        require(block.chainid == BASE_SEPOLIA, "Deploy: not Base Sepolia");
        require(validator != address(0), "Deploy: VALIDATOR_ADDRESS is zero");
        require(validator != msg.sender, "Deploy: validator must not be the deployer key");
        require(IDENTITY.code.length > 0 && REPUTATION.code.length > 0, "Deploy: ERC-8004 registries missing");

        vm.startBroadcast();
        gate = new QuorrelGate(IERC8004Identity(IDENTITY), IERC8004Reputation(REPUTATION), validator);
        board = new BountyBoard(gate);
        vm.stopBroadcast();

        console2.log("QuorrelGate", address(gate));
        console2.log("BountyBoard", address(board));
        console2.log("validator", validator);
    }
}
