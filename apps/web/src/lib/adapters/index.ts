import { mockAdapter } from "./mock";
import type { QuorrelAdapter } from "./types";

// The single switch between mock and real. Phase 4 adds the real adapter here.
const selected = process.env.NEXT_PUBLIC_CHAIN_ADAPTER ?? "mock";

// The submission deployment sets QUORREL_REQUIRE_REAL=1, so a mock build can never be submitted.
if (process.env.QUORREL_REQUIRE_REAL === "1" && selected === "mock") {
  throw new Error("QUORREL_REQUIRE_REAL=1 but NEXT_PUBLIC_CHAIN_ADAPTER is mock. Refusing to build a mock submission.");
}

export const adapter: QuorrelAdapter = mockAdapter;
export const usingMock = adapter.kind === "mock";
