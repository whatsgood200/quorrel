import { liveAdapter } from "./live";
import { mockAdapter } from "./mock";
import { realAdapter } from "./real";
import type { QuorrelAdapter } from "./types";

/**
 * The single switch between implementations, set per deployment:
 * - "mock": everything simulated (UI review)
 * - "live-reads": agent checks read live through the attester; wallet steps still simulated
 * - "live": everything real (MetaMask on Base Sepolia, Concordium Wallet for Web on testnet)
 */
export type AdapterMode = "mock" | "live-reads" | "live";

const selected = (process.env.NEXT_PUBLIC_CHAIN_ADAPTER ?? "mock") as AdapterMode;
const attesterUrl = process.env.NEXT_PUBLIC_ATTESTER_URL ?? "";
const bountyBoard = process.env.NEXT_PUBLIC_BOUNTY_BOARD ?? "";

if (selected !== "mock" && selected !== "live-reads" && selected !== "live") {
  throw new Error(`Unknown NEXT_PUBLIC_CHAIN_ADAPTER "${selected}"`);
}
if (selected !== "mock" && !/^https:\/\/|^http:\/\/localhost(:\d+)?$/.test(attesterUrl)) {
  throw new Error(`${selected} needs NEXT_PUBLIC_ATTESTER_URL (https, or http://localhost for development)`);
}
if (selected === "live" && !/^0x[0-9a-fA-F]{40}$/.test(bountyBoard)) {
  throw new Error("live needs NEXT_PUBLIC_BOUNTY_BOARD, the deployed BountyBoard address on Base Sepolia");
}
// The submission deployment sets QUORREL_REQUIRE_REAL=1, so a build with simulated parts can never be submitted.
if (process.env.QUORREL_REQUIRE_REAL === "1" && selected !== "live") {
  throw new Error(`QUORREL_REQUIRE_REAL=1 but the adapter is "${selected}", which still simulates wallet steps.`);
}

export const adapterMode: AdapterMode = selected;
export const adapter: QuorrelAdapter =
  selected === "live" ? realAdapter(attesterUrl, bountyBoard) : selected === "live-reads" ? liveAdapter(attesterUrl) : mockAdapter;
export const usingMock = adapter.kind === "mock";
