import { describe, expect, it } from "vitest";
import type { EvmAgent } from "./domain";
import { initialOnboarding, onboardingReducer, type OnboardingEvent, type OnboardingState } from "./onboarding";

const agent: EvmAgent = {
  erc8004Id: 4471,
  name: "Ledgerline",
  description: "test",
  owner: "0x7a3c91e04b5d2f68a19c0d4e8b62f3a5c1d09e47",
  chainName: "Base Sepolia",
  chainId: 84532,
};

const run = (events: OnboardingEvent[], from: OnboardingState = initialOnboarding) => events.reduce(onboardingReducer, from);

describe("onboarding state machine", () => {
  it("walks the happy path in order", () => {
    const s = run([
      { type: "WALLETS_READY" },
      { type: "PICK", agent, bytes: { hex: "ab", byteLength: 1 } },
      { type: "SIGNED", signature: "0xsig" },
      { type: "BOUND", tx: "bindtx" },
      { type: "REGISTERED", tx: "regtx", badge: "Rt4x" },
      { type: "PROGRESS", step: "verified" },
      { type: "ISSUED", baseTx: "0xbase" },
    ]);
    expect(s.phase).toBe("done");
    expect(s.busy).toBe(false);
    expect(s.baseTx).toBe("0xbase");
    expect(s.reached).toBe("verified");
  });

  it("refuses to skip a step: binding before signing does nothing", () => {
    const s = run([{ type: "WALLETS_READY" }, { type: "BOUND", tx: "bindtx" }]);
    expect(s.phase).toBe("pick");
    expect(s.bindTx).toBeNull();
  });

  it("a failure keeps the phase so the user retries the same step", () => {
    const atBind = run([
      { type: "WALLETS_READY" },
      { type: "PICK", agent, bytes: { hex: "ab", byteLength: 1 } },
      { type: "SIGNED", signature: "0xsig" },
      { type: "START" },
    ]);
    const failed = onboardingReducer(atBind, { type: "FAIL", error: { code: "REVERTED", message: "-7102", tx: "t" } });
    expect(failed.phase).toBe("bind");
    expect(failed.busy).toBe(false);
    expect(failed.error?.code).toBe("REVERTED");
    const retried = onboardingReducer(failed, { type: "START" });
    expect(retried.error).toBeNull();
  });

  it("ignores issuance progress outside the issue phase", () => {
    const s = run([{ type: "PROGRESS", step: "written" }]);
    expect(s.reached).toBeNull();
  });
});
