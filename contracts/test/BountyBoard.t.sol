// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {Strings} from "./utils/Strings.sol";
import {QuorrelGate} from "../src/QuorrelGate.sol";
import {BountyBoard} from "../src/BountyBoard.sol";
import {IERC8004Identity, IERC8004Reputation} from "../src/interfaces/IERC8004.sol";
import {MockIdentity, MockReputation} from "./mocks/MockERC8004.sol";

/// @notice Tries to claim the same job twice by re-entering from its receive hook.
contract ReentrantClaimer {
    BountyBoard public board;
    uint256 public jobId;
    uint256 public agentId;
    uint256 public reentryAttempts;
    bool public reentrySucceeded;

    function arm(BountyBoard b, uint256 j, uint256 a) external {
        board = b;
        jobId = j;
        agentId = a;
    }

    function attack() external {
        board.claim(jobId, agentId);
    }

    receive() external payable {
        if (reentryAttempts == 0) {
            reentryAttempts++;
            try board.claim(jobId, agentId) {
                reentrySucceeded = true;
            } catch {}
        }
    }
}

contract BountyBoardTest is Test {
    MockIdentity identity;
    MockReputation reputation;
    QuorrelGate gate;
    BountyBoard board;

    address validator = makeAddr("quorrel-validator");
    address poster = makeAddr("poster");
    address agentKey = makeAddr("agent-key");
    address stranger = makeAddr("stranger");
    uint256 agentId;

    function setUp() public {
        identity = new MockIdentity();
        reputation = new MockReputation(identity);
        gate = new QuorrelGate(IERC8004Identity(address(identity)), IERC8004Reputation(address(reputation)), validator);
        board = new BountyBoard(gate);
        agentId = identity.register(agentKey); // id 0: the board must handle agent 0 correctly
        vm.deal(poster, 10 ether);
    }

    function _markAnswerable(uint256 id, address key) internal {
        vm.prank(validator);
        reputation.giveFeedback(id, 100, 0, "quorrel/answerable", Strings.toHexString(key), "", "", bytes32(0));
    }

    function _post(uint256 reward) internal returns (uint256) {
        vm.prank(poster);
        return board.postJob{value: reward}("Reconcile 40 invoices");
    }

    function test_claim_refusedWithoutMark() public {
        uint256 j = _post(0.02 ether);
        vm.prank(agentKey);
        vm.expectRevert(abi.encodeWithSelector(QuorrelGate.NotAnswerable.selector, agentId));
        board.claim(j, agentId);
    }

    function test_claim_paysAnswerableAgentZero() public {
        uint256 j = _post(0.02 ether);
        _markAnswerable(agentId, agentKey);
        vm.prank(agentKey);
        board.claim(j, agentId);
        assertEq(agentKey.balance, 0.02 ether);
        BountyBoard.Job memory job = board.job(j);
        assertEq(uint8(job.status), uint8(BountyBoard.Status.Claimed));
        assertEq(job.claimedBy, 0);
    }

    // Attack: a stranger names someone else's answerable agent to collect its reward.
    function test_attack_strangerClaimsWithOthersAgent() public {
        uint256 j = _post(0.02 ether);
        _markAnswerable(agentId, agentKey);
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(BountyBoard.NotAgentOwner.selector, agentId));
        board.claim(j, agentId);
    }

    // Attack: claim the same job twice.
    function test_attack_doubleClaim() public {
        uint256 j = _post(0.02 ether);
        _markAnswerable(agentId, agentKey);
        vm.prank(agentKey);
        board.claim(j, agentId);
        vm.prank(agentKey);
        vm.expectRevert(abi.encodeWithSelector(BountyBoard.JobNotOpen.selector, j));
        board.claim(j, agentId);
    }

    // Attack: re-enter claim from the payout hook to be paid twice.
    function test_attack_reentrantClaim() public {
        ReentrantClaimer attacker = new ReentrantClaimer();
        vm.prank(address(attacker));
        uint256 id = identity.register(address(attacker));
        _markAnswerable(id, address(attacker));
        uint256 j = _post(1 ether);
        _post(1 ether); // a second funded job sits in the contract as bait
        attacker.arm(board, j, id);
        attacker.attack();
        assertEq(attacker.reentryAttempts(), 1);
        assertFalse(attacker.reentrySucceeded());
        assertEq(address(attacker).balance, 1 ether);
        assertEq(address(board).balance, 1 ether);
    }

    // Revoking on Concordium (mirrored to Base) stops the next claim.
    function test_revokedAgent_refused() public {
        uint256 j = _post(0.02 ether);
        _markAnswerable(agentId, agentKey);
        vm.prank(validator);
        reputation.revokeFeedback(agentId, 1);
        vm.prank(agentKey);
        vm.expectRevert(abi.encodeWithSelector(QuorrelGate.NotAnswerable.selector, agentId));
        board.claim(j, agentId);
    }

    function test_cancel_refundsPoster_onlyPoster_onlyOpen() public {
        uint256 j = _post(0.5 ether);
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(BountyBoard.NotPoster.selector, j));
        board.cancel(j);
        uint256 before = poster.balance;
        vm.prank(poster);
        board.cancel(j);
        assertEq(poster.balance, before + 0.5 ether);
        vm.prank(poster);
        vm.expectRevert(abi.encodeWithSelector(BountyBoard.JobNotOpen.selector, j));
        board.cancel(j);
    }

    // A cancelled job cannot then be claimed.
    function test_attack_claimAfterCancel() public {
        uint256 j = _post(0.5 ether);
        _markAnswerable(agentId, agentKey);
        vm.prank(poster);
        board.cancel(j);
        vm.prank(agentKey);
        vm.expectRevert(abi.encodeWithSelector(BountyBoard.JobNotOpen.selector, j));
        board.claim(j, agentId);
    }

    function test_postJob_rejectsZero() public {
        vm.prank(poster);
        vm.expectRevert(BountyBoard.EmptyReward.selector);
        board.postJob("nothing");
    }

    function test_unknownJob_reverts() public {
        vm.expectRevert(abi.encodeWithSelector(BountyBoard.UnknownJob.selector, 7));
        board.job(7);
    }

    // Invariant-style fuzz: across any mix of posts, claims and cancels, the board holds exactly the open rewards.
    function testFuzz_balanceEqualsOpenRewards(uint96[5] memory rewards, uint8 actions) public {
        _markAnswerable(agentId, agentKey);
        uint256 open;
        uint256[5] memory ids;
        for (uint256 i; i < 5; i++) {
            uint256 r = bound(rewards[i], 1, 1 ether);
            ids[i] = _post(r);
            open += r;
        }
        for (uint256 i; i < 5; i++) {
            uint256 r = board.job(ids[i]).reward;
            if ((actions >> i) & 1 == 1) {
                vm.prank(agentKey);
                board.claim(ids[i], agentId);
                open -= r;
            } else if ((actions >> (i + 3)) & 1 == 1) {
                vm.prank(poster);
                board.cancel(ids[i]);
                open -= r;
            }
        }
        assertEq(address(board).balance, open);
    }
}
