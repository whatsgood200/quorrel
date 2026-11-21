import type { AtlasStats } from "./domain";

/**
 * Numbers we measured ourselves, not sample data. Sources and scripts are listed on the Atlas page.
 * Mainnet links: every agent re-read with the registry's agent_of view, 21 Nov 2026 (scripts/survey/links_onchain.py).
 * Feedback: first 10,000 ERC-8004 entries on Base Sepolia, up to block 39,900,861 (scripts/spikes/bslogs.mjs).
 */
export const ATLAS: AtlasStats = {
  agents: 5176,
  owners: 114,
  crossChainLinked: 2464,
  evmLinked: 596,
  brokenBadgePct: 15,
  erc8004FeedbackScanned: 10000,
  erc8004FeedbackFromConcordium: 0,
  asOf: "2026-11-21",
  network: "Concordium mainnet",
};
