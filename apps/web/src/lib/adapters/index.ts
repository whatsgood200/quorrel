import { liveAdapter } from "./live";
import { mockAdapter } from "./mock";
import type { QuorrelAdapter } from "./types";

/**
 * The single switch between implementations, set per deployment:
 * - "mock": everything simulated (UI review)
 * - "live-reads": agent checks read live through the attester; wallet steps still simulated
 * Phase 4 adds "live" once wallet flows and contracts are real.
 */
export type AdapterMode = "mock" | "live-reads";

const selected = (process.env.NEXT_PUBLIC_CHAIN_ADAPTER ?? "mock") as AdapterMode;
const attesterUrl = process.env.NEXT_PUBLIC_ATTESTER_URL ?? "";

if (selected !== "mock" && selected !== "live-reads") {
  throw new Error(`Unknown NEXT_PUBLIC_CHAIN_ADAPTER "${selected}"`);
}
if (selected === "live-reads" && !/^https:\/\/|^http:\/\/localhost(:\d+)?$/.test(attesterUrl)) {
  throw new Error("live-reads needs NEXT_PUBLIC_ATTESTER_URL (https, or http://localhost for development)");
}
// The submission deployment sets QUORREL_REQUIRE_REAL=1, so a build with simulated parts can never be submitted.
if (process.env.QUORREL_REQUIRE_REAL === "1") {
  throw new Error(`QUORREL_REQUIRE_REAL=1 but the adapter is "${selected}", which still simulates wallet steps.`);
}

export const adapterMode: AdapterMode = selected;
export const adapter: QuorrelAdapter = selected === "live-reads" ? liveAdapter(attesterUrl) : mockAdapter;
export const usingMock = adapter.kind === "mock";
