import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";

describe("loadConfig", () => {
  it("uses testnet defaults confirmed in docs/spikes.md", () => {
    const c = loadConfig({});
    expect(c.CIS8004_CONTRACT).toBe("12802,0");
    expect(c.CIS8_CONTRACT).toBe("12801,0");
    expect(c.BASE_CHAIN_ID).toBe(84532);
  });

  it("rejects a malformed contract address", () => {
    expect(() => loadConfig({ CIS8_CONTRACT: "12801" })).toThrow(/CIS8_CONTRACT/);
  });

  it("rejects a malformed EVM address", () => {
    expect(() => loadConfig({ ERC8004_REPUTATION: "0x123" })).toThrow(/ERC8004_REPUTATION/);
  });

  // Regression: an empty MARKS_FROM_BLOCK from the host must not become block 0 (a scan from genesis never ends).
  it("treats empty optional fields as unset, never as 0", () => {
    const c = loadConfig({ MARKS_FROM_BLOCK: "", CCD_FACILITATOR_ADDRESS: "  ", PAY_TO: "" });
    expect(c.MARKS_FROM_BLOCK).toBeUndefined();
    expect(c.CCD_FACILITATOR_ADDRESS).toBeUndefined();
    expect(c.PAY_TO).toBeUndefined();
    expect(loadConfig({ MARKS_FROM_BLOCK: "61650000" }).MARKS_FROM_BLOCK).toBe(61650000);
    expect(() => loadConfig({ MARKS_FROM_BLOCK: "0" })).toThrow(/MARKS_FROM_BLOCK/);
  });
});
