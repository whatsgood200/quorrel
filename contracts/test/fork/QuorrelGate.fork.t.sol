// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {Strings} from "../utils/Strings.sol";
import {QuorrelGate} from "../../src/QuorrelGate.sol";
import {BountyBoard} from "../../src/BountyBoard.sol";
import {IERC8004Identity, IERC8004Reputation} from "../../src/interfaces/IERC8004.sol";

interface IRealIdentity {
    function register() external returns (uint256 agentId);
    function transferFrom(address from, address to, uint256 tokenId) external;
}

/// @notice Runs QuorrelGate against the live ERC-8004 v2.0.0 registries on Base Sepolia (forked locally).
/// Off by default so CI does not depend on a public RPC: run with `RUN_FORK=true forge test --match-path "test/fork/*"`.
contract QuorrelGateForkTest is Test {
    address constant IDENTITY = 0x8004A818BFB912233c491871b3d84c89A494BD9e;
    address constant REPUTATION = 0x8004B663056A597Dffe9eCcC1965A193B7388713;

    QuorrelGate gate;
    BountyBoard board;
    address validator = makeAddr("quorrel-validator");
    address agentKey = makeAddr("agent-key");
    address stranger = makeAddr("stranger");
    uint256 agentId;
    bool enabled;

    function setUp() public {
        enabled = vm.envOr("RUN_FORK", false);
        if (!enabled) return;
        vm.createSelectFork("base_sepolia");
        gate = new QuorrelGate(IERC8004Identity(IDENTITY), IERC8004Reputation(REPUTATION), validator);
        board = new BountyBoard(gate);
        vm.prank(agentKey);
        agentId = IRealIdentity(IDENTITY).register();
    }

    function _mark(address writer) internal {
        vm.prank(writer);
        IERC8004Reputation(REPUTATION).giveFeedback(
            agentId, 100, 0, "quorrel/answerable", Strings.toHexString(agentKey), "", "", keccak256("evidence")
        );
    }

    function test_fork_fullLifecycle() public {
        if (!enabled) vm.skip(true);
        assertFalse(gate.isAnswerable(agentId), "fresh agent must not be answerable");

        _mark(validator);
        (bool ok, uint64 idx, address key) = gate.status(agentId);
        assertTrue(ok, "validator mark must count on the live registry");
        assertEq(key, agentKey);

        vm.deal(address(this), 1 ether);
        uint256 job = board.postJob{value: 0.01 ether}("fork job");
        vm.prank(agentKey);
        board.claim(job, agentId);
        assertEq(agentKey.balance, 0.01 ether);

        vm.prank(validator);
        IERC8004Reputation(REPUTATION).revokeFeedback(agentId, idx);
        assertFalse(gate.isAnswerable(agentId), "revoked mark must stop counting");
    }

    function test_fork_attack_forgedTagIgnored() public {
        if (!enabled) vm.skip(true);
        _mark(stranger);
        assertFalse(gate.isAnswerable(agentId));
    }

    function test_fork_attack_ownerCannotMarkOwnAgent() public {
        if (!enabled) vm.skip(true);
        vm.prank(agentKey);
        vm.expectRevert(bytes("Self-feedback not allowed"));
        IERC8004Reputation(REPUTATION).giveFeedback(
            agentId, 100, 0, "quorrel/answerable", Strings.toHexString(agentKey), "", "", bytes32(0)
        );
    }

    function test_fork_attack_transferVoidsMark() public {
        if (!enabled) vm.skip(true);
        _mark(validator);
        vm.prank(agentKey);
        IRealIdentity(IDENTITY).transferFrom(agentKey, stranger, agentId);
        assertFalse(gate.isAnswerable(agentId));
    }
}
