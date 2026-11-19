// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC8004Identity, IERC8004Reputation} from "../../src/interfaces/IERC8004.sol";

/// @notice Minimal stand-ins that follow the v2.0.0 rules Quorrel depends on:
/// ids start at 0, ownerOf reverts for unknown ids, feedback indexes start at 1 per (agent, client),
/// self-feedback by the owner is refused, and only the writer can revoke its own feedback.
contract MockIdentity is IERC8004Identity {
    mapping(uint256 => address) private _owners;
    uint256 public nextId;

    function register(address owner) external returns (uint256 id) {
        id = nextId++;
        _owners[id] = owner;
    }

    function transfer(uint256 id, address to) external {
        require(_owners[id] == msg.sender, "not owner");
        _owners[id] = to;
    }

    function burn(uint256 id) external {
        require(_owners[id] == msg.sender, "not owner");
        delete _owners[id];
    }

    function ownerOf(uint256 id) external view returns (address o) {
        o = _owners[id];
        require(o != address(0), "ERC721NonexistentToken");
    }
}

contract MockReputation is IERC8004Reputation {
    struct F {
        int128 value;
        uint8 decimals;
        string tag1;
        string tag2;
        bool revoked;
    }

    MockIdentity public immutable identity;
    mapping(uint256 => mapping(address => mapping(uint64 => F))) private _f;
    mapping(uint256 => mapping(address => uint64)) private _last;

    constructor(MockIdentity identity_) {
        identity = identity_;
    }

    function giveFeedback(
        uint256 agentId,
        int128 value,
        uint8 valueDecimals,
        string calldata tag1,
        string calldata tag2,
        string calldata,
        string calldata,
        bytes32
    ) external {
        require(identity.ownerOf(agentId) != msg.sender, "Self-feedback not allowed");
        uint64 i = ++_last[agentId][msg.sender];
        _f[agentId][msg.sender][i] = F(value, valueDecimals, tag1, tag2, false);
    }

    function revokeFeedback(uint256 agentId, uint64 feedbackIndex) external {
        require(feedbackIndex > 0 && feedbackIndex <= _last[agentId][msg.sender], "index out of bounds");
        require(!_f[agentId][msg.sender][feedbackIndex].revoked, "Already revoked");
        _f[agentId][msg.sender][feedbackIndex].revoked = true;
    }

    function getLastIndex(uint256 agentId, address client) external view returns (uint64) {
        return _last[agentId][client];
    }

    function readFeedback(uint256 agentId, address client, uint64 i)
        external
        view
        returns (int128, uint8, string memory, string memory, bool)
    {
        require(i > 0 && i <= _last[agentId][client], "index out of bounds");
        F storage f = _f[agentId][client][i];
        return (f.value, f.decimals, f.tag1, f.tag2, f.revoked);
    }
}
