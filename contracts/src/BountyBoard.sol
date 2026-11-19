// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC8004Identity} from "./interfaces/IERC8004.sol";
import {QuorrelGate} from "./QuorrelGate.sol";

/// @title BountyBoard (demo)
/// @notice A job board on Base that pays only agents with a live Quorrel mark.
/// Anyone can post a funded job; the poster can cancel it while unclaimed. The first answerable agent
/// whose owner calls `claim` is paid the reward. This is a demo of QuorrelGate, not a work-verification system:
/// payment happens on claim, not on delivery.
contract BountyBoard {
    enum Status {
        Open,
        Claimed,
        Cancelled
    }

    struct Job {
        address poster;
        uint96 reward;
        Status status;
        uint256 claimedBy; // ERC-8004 agent id; meaningful only when status is Claimed (ids start at 0)
        string title;
    }

    QuorrelGate public immutable gate;
    IERC8004Identity public immutable identity;

    Job[] private _jobs;

    event JobPosted(uint256 indexed jobId, address indexed poster, uint256 reward, string title);
    event JobClaimed(uint256 indexed jobId, uint256 indexed agentId, address indexed payee, uint256 reward);
    event JobCancelled(uint256 indexed jobId);

    error EmptyReward();
    error RewardTooLarge();
    error JobNotOpen(uint256 jobId);
    error NotAgentOwner(uint256 agentId);
    error NotPoster(uint256 jobId);
    error PaymentFailed();
    error UnknownJob(uint256 jobId);

    constructor(QuorrelGate gate_) {
        gate = gate_;
        identity = gate_.identity();
    }

    function postJob(string calldata title) external payable returns (uint256 jobId) {
        if (msg.value == 0) revert EmptyReward();
        if (msg.value > type(uint96).max) revert RewardTooLarge();
        jobId = _jobs.length;
        _jobs.push(Job({poster: msg.sender, reward: uint96(msg.value), status: Status.Open, claimedBy: 0, title: title}));
        emit JobPosted(jobId, msg.sender, msg.value, title);
    }

    /// @notice Pays `jobId`'s reward to the caller if the caller owns `agentId` and the agent is answerable.
    function claim(uint256 jobId, uint256 agentId) external {
        Job storage item = _job(jobId);
        if (item.status != Status.Open) revert JobNotOpen(jobId);
        if (identity.ownerOf(agentId) != msg.sender) revert NotAgentOwner(agentId);
        gate.requireAnswerable(agentId);

        // Effects before the transfer: a reentrant call finds the job closed.
        item.status = Status.Claimed;
        item.claimedBy = agentId;
        uint256 reward = item.reward;
        emit JobClaimed(jobId, agentId, msg.sender, reward);

        (bool sent,) = msg.sender.call{value: reward}("");
        if (!sent) revert PaymentFailed();
    }

    function cancel(uint256 jobId) external {
        Job storage item = _job(jobId);
        if (item.poster != msg.sender) revert NotPoster(jobId);
        if (item.status != Status.Open) revert JobNotOpen(jobId);
        item.status = Status.Cancelled;
        uint256 reward = item.reward;
        emit JobCancelled(jobId);

        (bool sent,) = msg.sender.call{value: reward}("");
        if (!sent) revert PaymentFailed();
    }

    function jobCount() external view returns (uint256) {
        return _jobs.length;
    }

    function job(uint256 jobId) external view returns (Job memory) {
        return _job(jobId);
    }

    function _job(uint256 jobId) private view returns (Job storage) {
        if (jobId >= _jobs.length) revert UnknownJob(jobId);
        return _jobs[jobId];
    }
}
