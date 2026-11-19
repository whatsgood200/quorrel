// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @notice The parts of the ERC-8004 v2.0.0 Identity Registry that Quorrel reads.
/// Source: erc-8004/erc-8004-contracts, IdentityRegistryUpgradeable.sol (ERC-721 based).
interface IERC8004Identity {
    function ownerOf(uint256 agentId) external view returns (address);
}

/// @notice The parts of the ERC-8004 v2.0.0 Reputation Registry that Quorrel reads and writes.
/// Source: erc-8004/erc-8004-contracts, ReputationRegistryUpgradeable.sol lines 95 to 186.
interface IERC8004Reputation {
    function giveFeedback(
        uint256 agentId,
        int128 value,
        uint8 valueDecimals,
        string calldata tag1,
        string calldata tag2,
        string calldata endpoint,
        string calldata feedbackURI,
        bytes32 feedbackHash
    ) external;

    function revokeFeedback(uint256 agentId, uint64 feedbackIndex) external;

    function getLastIndex(uint256 agentId, address clientAddress) external view returns (uint64);

    function readFeedback(uint256 agentId, address clientAddress, uint64 feedbackIndex)
        external
        view
        returns (int128 value, uint8 valueDecimals, string memory tag1, string memory tag2, bool isRevoked);
}
