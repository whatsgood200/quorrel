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
});
