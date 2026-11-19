// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC8004Identity, IERC8004Reputation} from "./interfaces/IERC8004.sol";

/// @title QuorrelGate
/// @notice Answers one question for any contract on this chain: does a verified, answerable person
/// stand behind this ERC-8004 agent right now?
///
/// A mark is the latest feedback that Quorrel's validator wrote on the agent in ERC-8004's own
/// Reputation Registry. It counts only when all of these hold:
///   1. it was written by `validator` (anyone can post feedback with the same tag, so the writer is what matters),
///   2. it is not revoked,
///   3. tag1 is exactly "quorrel/answerable" and the value is exactly 100 with 0 decimals,
///   4. tag2 encodes the Ethereum key that was bound on Concordium, and that key still owns the agent.
/// Rule 4 means a transfer of the agent on this chain voids the mark at once, before any attester reacts.
contract QuorrelGate {
    string public constant TAG = "quorrel/answerable";
    int128 public constant MARK_VALUE = 100;

    IERC8004Identity public immutable identity;
    IERC8004Reputation public immutable reputation;
    address public immutable validator;

    bytes32 private constant TAG_HASH = keccak256(bytes(TAG));

    error NotAnswerable(uint256 agentId);
    error ZeroAddress();

    constructor(IERC8004Identity identity_, IERC8004Reputation reputation_, address validator_) {
        if (address(identity_) == address(0) || address(reputation_) == address(0) || validator_ == address(0)) {
            revert ZeroAddress();
        }
        identity = identity_;
        reputation = reputation_;
        validator = validator_;
    }

    /// @notice True when the agent carries a live Quorrel mark (see contract notes).
    function isAnswerable(uint256 agentId) public view returns (bool) {
        (bool ok,,) = status(agentId);
        return ok;
    }

    /// @notice Reverts with NotAnswerable unless the agent carries a live mark.
    function requireAnswerable(uint256 agentId) external view {
        if (!isAnswerable(agentId)) revert NotAnswerable(agentId);
    }

    /// @notice The full verdict with the evidence a caller may want to log.
    /// @return answerable whether the mark currently counts
    /// @return markIndex the validator's latest feedback index for this agent (0 if none)
    /// @return boundKey the Ethereum key the mark was issued for (zero if the mark is malformed or absent)
    function status(uint256 agentId) public view returns (bool answerable, uint64 markIndex, address boundKey) {
        markIndex = reputation.getLastIndex(agentId, validator);
        if (markIndex == 0) return (false, 0, address(0));

        (int128 value, uint8 decimals, string memory tag1, string memory tag2, bool revoked) =
            reputation.readFeedback(agentId, validator, markIndex);
        if (revoked || value != MARK_VALUE || decimals != 0 || keccak256(bytes(tag1)) != TAG_HASH) {
            return (false, markIndex, address(0));
        }

        bool parsed;
        (parsed, boundKey) = parseAddress(tag2);
        if (!parsed) return (false, markIndex, address(0));

        // ownerOf reverts for a burned or unknown agent; treat that as not answerable.
        try identity.ownerOf(agentId) returns (address owner) {
            answerable = owner == boundKey;
        } catch {
            answerable = false;
        }
    }

    /// @notice Strictly parses "0x" followed by exactly 40 hex characters (either case).
    function parseAddress(string memory s) public pure returns (bool ok, address addr) {
        bytes memory b = bytes(s);
        if (b.length != 42 || b[0] != "0" || (b[1] != "x" && b[1] != "X")) return (false, address(0));
        uint160 acc;
        for (uint256 i = 2; i < 42; i++) {
            uint8 c = uint8(b[i]);
            uint8 v;
            if (c >= 48 && c <= 57) v = c - 48; // 0-9
            else if (c >= 97 && c <= 102) v = c - 87; // a-f
            else if (c >= 65 && c <= 70) v = c - 55; // A-F
            else return (false, address(0));
            acc = (acc << 4) | uint160(v);
        }
        return (true, address(acc));
    }
}
