// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {Strings} from "./utils/Strings.sol";
import {QuorrelGate} from "../src/QuorrelGate.sol";
import {IERC8004Identity, IERC8004Reputation} from "../src/interfaces/IERC8004.sol";
import {MockIdentity, MockReputation} from "./mocks/MockERC8004.sol";

contract QuorrelGateTest is Test {
    MockIdentity identity;
    MockReputation reputation;
    QuorrelGate gate;

    address validator = makeAddr("quorrel-validator");
    address agentKey = makeAddr("agent-key");
    address stranger = makeAddr("stranger");
    uint256 agentId;

    function setUp() public {
        identity = new MockIdentity();
        reputation = new MockReputation(identity);
        gate = new QuorrelGate(IERC8004Identity(address(identity)), IERC8004Reputation(address(reputation)), validator);
        identity.register(address(0xdead)); // agent 0 exists, so tests also cover id 0 handling elsewhere
        agentId = identity.register(agentKey);
    }

    function _mark(address writer, uint256 id, int128 value, uint8 dec, string memory tag1, string memory tag2) internal {
        vm.prank(writer);
        reputation.giveFeedback(id, value, dec, tag1, tag2, "", "", bytes32(0));
    }

    function _validMark(uint256 id, address key) internal {
        _mark(validator, id, 100, 0, "quorrel/answerable", Strings.toHexString(key));
    }

    function test_noMark_notAnswerable() public view {
        (bool ok, uint64 idx, address key) = gate.status(agentId);
        assertFalse(ok);
        assertEq(idx, 0);
        assertEq(key, address(0));
    }

    function test_validMark_answerable() public {
        _validMark(agentId, agentKey);
        (bool ok, uint64 idx, address key) = gate.status(agentId);
        assertTrue(ok);
        assertEq(idx, 1);
        assertEq(key, agentKey);
        gate.requireAnswerable(agentId);
    }

    // Attack: anyone can post feedback with Quorrel's tag. Only the validator's counts.
    function test_attack_forgedTagFromStranger_ignored() public {
        _mark(stranger, agentId, 100, 0, "quorrel/answerable", Strings.toHexString(agentKey));
        assertFalse(gate.isAnswerable(agentId));
        vm.expectRevert(abi.encodeWithSelector(QuorrelGate.NotAnswerable.selector, agentId));
        gate.requireAnswerable(agentId);
    }

    function test_revokedMark_notAnswerable() public {
        _validMark(agentId, agentKey);
        vm.prank(validator);
        reputation.revokeFeedback(agentId, 1);
        assertFalse(gate.isAnswerable(agentId));
    }

    // Attack: only the writer can revoke, so a stranger cannot strip a mark.
    function test_attack_strangerCannotRevokeMark() public {
        _validMark(agentId, agentKey);
        vm.prank(stranger);
        vm.expectRevert("index out of bounds");
        reputation.revokeFeedback(agentId, 1);
        assertTrue(gate.isAnswerable(agentId));
    }

    function test_reissueAfterRevoke_answerableAgain() public {
        _validMark(agentId, agentKey);
        vm.prank(validator);
        reputation.revokeFeedback(agentId, 1);
        _validMark(agentId, agentKey);
        (bool ok, uint64 idx,) = gate.status(agentId);
        assertTrue(ok);
        assertEq(idx, 2);
    }

    // Attack: buy or receive a marked agent. The new owner is not the bound key, so the mark stops counting.
    function test_attack_transferVoidsMark() public {
        _validMark(agentId, agentKey);
        vm.prank(agentKey);
        identity.transfer(agentId, stranger);
        assertFalse(gate.isAnswerable(agentId));
    }

    // A mark issued for one agent's key does not transfer to another agent owned by someone else.
    function test_markForOtherKey_notAnswerable() public {
        _validMark(agentId, stranger);
        assertFalse(gate.isAnswerable(agentId));
    }

    function test_wrongTag_notAnswerable() public {
        _mark(validator, agentId, 100, 0, "quorrel/answerable ", Strings.toHexString(agentKey));
        assertFalse(gate.isAnswerable(agentId));
    }

    function test_wrongValueOrDecimals_notAnswerable() public {
        _mark(validator, agentId, 99, 0, "quorrel/answerable", Strings.toHexString(agentKey));
        assertFalse(gate.isAnswerable(agentId));
        _mark(validator, agentId, 100, 2, "quorrel/answerable", Strings.toHexString(agentKey));
        assertFalse(gate.isAnswerable(agentId));
    }

    // The latest validator feedback is authoritative, even if an older one was valid.
    function test_latestMarkWins() public {
        _validMark(agentId, agentKey);
        _mark(validator, agentId, 0, 0, "quorrel/answerable", Strings.toHexString(agentKey));
        assertFalse(gate.isAnswerable(agentId));
    }

    function test_unknownAgent_notAnswerable() public view {
        assertFalse(gate.isAnswerable(999));
    }

    // A marked agent that is later burned: ownerOf reverts, and the gate must answer false instead of bricking callers.
    function test_burnedMarkedAgent_falseNotRevert() public {
        _validMark(agentId, agentKey);
        vm.prank(agentKey);
        identity.burn(agentId);
        assertFalse(gate.isAnswerable(agentId));
    }

    function test_malformedTag2_notAnswerable() public {
        _mark(validator, agentId, 100, 0, "quorrel/answerable", "0xnot-an-address");
        assertFalse(gate.isAnswerable(agentId));
    }

    function test_constructor_rejectsZero() public {
        vm.expectRevert(QuorrelGate.ZeroAddress.selector);
        new QuorrelGate(IERC8004Identity(address(0)), IERC8004Reputation(address(reputation)), validator);
    }

    // parseAddress round-trips every address, in lower case and mixed case.
    function testFuzz_parseAddress_roundTrip(address a) public view {
        (bool ok, address back) = gate.parseAddress(Strings.toHexString(a));
        assertTrue(ok);
        assertEq(back, a);
        (ok, back) = gate.parseAddress(Strings.toChecksumHexString(a));
        assertTrue(ok);
        assertEq(back, a);
    }

    // parseAddress never accepts a string of the wrong length.
    function testFuzz_parseAddress_rejectsWrongLength(bytes memory raw) public view {
        vm.assume(raw.length != 42);
        (bool ok, address back) = gate.parseAddress(string(raw));
        assertFalse(ok);
        assertEq(back, address(0));
    }

    // Any non-hex character anywhere in the body is refused.
    function testFuzz_parseAddress_rejectsNonHex(uint8 pos, bytes1 bad) public view {
        pos = uint8(bound(pos, 2, 41));
        uint8 c = uint8(bad);
        vm.assume(!((c >= 48 && c <= 57) || (c >= 97 && c <= 102) || (c >= 65 && c <= 70)));
        bytes memory s = bytes(Strings.toHexString(agentKey));
        s[pos] = bad;
        (bool ok,) = gate.parseAddress(string(s));
        assertFalse(ok);
    }

    // Whatever a non-validator writes, the verdict does not change.
    function testFuzz_onlyValidatorCounts(address writer, int128 value, uint8 dec, string calldata tag1) public {
        vm.assume(writer != validator && writer != agentKey && writer != address(0));
        _mark(writer, agentId, value, dec, tag1, Strings.toHexString(agentKey));
        assertFalse(gate.isAnswerable(agentId));
    }
}
