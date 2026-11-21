import { describe, expect, it } from "vitest";
import { erc8004IdFromCard, MAX_CARD_BYTES } from "../src/core/card.js";
import { decide } from "../src/core/decide.js";
import { buildEvidence, canonicalize, evidenceHash } from "../src/core/evidence.js";
import { compressSecp256k1, evmAddressFromUncompressed, isEvmNamespace } from "../src/core/evm.js";
import type { Facts } from "../src/core/types.js";

// secp256k1 generator point = public key of private key 1; its address is a well-known vector.
const G =
  "0479be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8";
const G_ADDR = "0x7e5f4552091a69125d5dfcb7b8c2659029395bdf";
const REGISTRY = "eip155:84532:0x8004A818BFB912233c491871b3d84c89A494BD9e";
const NOW = new Date("2026-11-20T00:00:00Z");
const OWNER = "4F8kqLzRx2Vb9TmNwUe6JhD3sPaYcG7XoK1nBtQvM5iE2rHfWj";

const card = (regs: unknown) => new TextEncoder().encode(JSON.stringify({ name: "Ledgerline", registrations: regs }));

function facts(over: Partial<Facts> = {}): Facts {
  const c = erc8004IdFromCard(card([{ agentId: 4471, agentRegistry: REGISTRY }]), REGISTRY);
  return {
    agent: {
      tokenId: 1307,
      badge: "Rt4xHc8mQa2ZpVn6Wk3Ys",
      ownerAccount: OWNER,
      agentUri: "https://example.org/card.json",
      metadataHashHex: "error" in c ? null : c.sha256,
      status: "Active",
      externalReference: { kind: "Cis8", namespace: "eip155:84532", keyType: "secp256k1-uncompressed", publicKeyHex: G },
    },
    keyOwner: OWNER,
    card: c,
    baseOwner: G_ADDR,
    credential: { ipIdentity: 3, idpName: "Digital Trust Solutions TestNet", guardianIds: [1, 2, 3], threshold: 2, validTo: "203012" },
    fleetSize: 1,
    ...over,
  };
}

describe("evm address derivation", () => {
  it("matches the private-key-1 vector", () => {
    expect(evmAddressFromUncompressed(G)).toBe(G_ADDR);
  });
  it("refuses keys without the 04 prefix or of the wrong length", () => {
    expect(evmAddressFromUncompressed(G.slice(2))).toBeNull();
    expect(evmAddressFromUncompressed(G + "00")).toBeNull();
    expect(evmAddressFromUncompressed("0x" + G.replace("04", "02"))).toBeNull();
  });
  it("compresses keys the way CIS-8 stores them", () => {
    // The generator's y ends in ...b8 (even), so the compressed form starts 02. Vector checked against a live CIS-8 binding.
    expect(compressSecp256k1(G)).toBe("0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798");
    const live = "04bc4a00416970b4b13ca30d346660fc0ed8b1509592a46dc8efb8bbaefb2189c0b05e31c592276896f71324513ac647e568b82b6deff2fd3a8ca85e23bcf8a478";
    expect(compressSecp256k1(live)).toBe("02bc4a00416970b4b13ca30d346660fc0ed8b1509592a46dc8efb8bbaefb2189c0");
    expect(compressSecp256k1("02" + "11".repeat(32))).toBeNull();
  });
  it("accepts only eip155 namespaces with numeric chain ids", () => {
    expect(isEvmNamespace("eip155:1")).toBe(true);
    expect(isEvmNamespace("eip155:84532")).toBe(true);
    expect(isEvmNamespace("solana:mainnet")).toBe(false);
    expect(isEvmNamespace("eip155:1;evil")).toBe(false);
  });
});

describe("agent card parsing (attacker-controlled input)", () => {
  it("finds the single matching registration, case-insensitively", () => {
    const r = erc8004IdFromCard(card([{ agentId: "4471", agentRegistry: REGISTRY.toLowerCase() }]), REGISTRY);
    expect("error" in r ? null : r.erc8004AgentId).toBe(4471);
  });
  it("refuses two registrations on our registry (ambiguity attack)", () => {
    const r = erc8004IdFromCard(card([{ agentId: 1, agentRegistry: REGISTRY }, { agentId: 2, agentRegistry: REGISTRY }]), REGISTRY);
    expect("error" in r ? "err" : r.erc8004AgentId).toBeNull();
  });
  it("ignores registrations on other chains or registries", () => {
    const r = erc8004IdFromCard(card([{ agentId: 1, agentRegistry: "eip155:1:0x8004A818BFB912233c491871b3d84c89A494BD9e" }]), REGISTRY);
    expect("error" in r ? "err" : r.erc8004AgentId).toBeNull();
  });
  it("refuses non-integer, negative or huge ids", () => {
    for (const bad of [-1, 1.5, "1e3", "0x10", Number.MAX_SAFE_INTEGER + 2, null]) {
      const r = erc8004IdFromCard(card([{ agentId: bad, agentRegistry: REGISTRY }]), REGISTRY);
      expect("error" in r ? "err" : r.erc8004AgentId).toBeNull();
    }
  });
  it("refuses oversized, empty or non-JSON cards", () => {
    expect("error" in erc8004IdFromCard(new Uint8Array(MAX_CARD_BYTES + 1), REGISTRY)).toBe(true);
    expect("error" in erc8004IdFromCard(new Uint8Array(), REGISTRY)).toBe(true);
    expect("error" in erc8004IdFromCard(new TextEncoder().encode("<html>"), REGISTRY)).toBe(true);
    expect("error" in erc8004IdFromCard(new Uint8Array([0xff, 0xfe, 0x7b]), REGISTRY)).toBe(true);
  });
});

describe("decide", () => {
  it("marks when every check passes", () => {
    expect(decide(facts(), false, NOW)).toEqual({ action: "mark", evmAddress: G_ADDR, erc8004AgentId: 4471 });
  });
  it("does nothing when already marked and still valid (idempotent)", () => {
    expect(decide(facts(), true, NOW).action).toBe("none");
  });

  const attacks: [string, Partial<Facts>, RegExp][] = [
    ["agent revoked on Concordium", { agent: { ...facts().agent, status: "Revoked" } }, /revoked on Concordium/],
    ["no key linked", { agent: { ...facts().agent, externalReference: null } }, /no CIS-8 key/],
    ["Solana key cannot vouch for an EVM agent", { agent: { ...facts().agent, externalReference: { kind: "Cis8", namespace: "solana:mainnet", keyType: "ed25519", publicKeyHex: "aa" } } }, /not an EVM key/],
    ["references a key bound by someone else", { keyOwner: "3whdieGHx43KKRwQYbC5pAUdmWZ61B7yreNRU9i36MtdCvajR8" }, /different Concordium account/],
    ["references a key nobody bound", { keyOwner: null }, /not bound/],
    ["card swapped after registration", { agent: { ...facts().agent, metadataHashHex: "00".repeat(32) } }, /does not match its on-chain hash/],
    ["card names an agent the key does not own", { baseOwner: "0x000000000000000000000000000000000000dead" }, /does not own the ERC-8004 agent/],
    ["agent on Base was burned or unknown", { baseOwner: null }, /does not own the ERC-8004 agent/],
    ["expired credential", { credential: { ...facts().credential!, validTo: "202610" } }, /credential expired/],
    ["garbage expiry", { credential: { ...facts().credential!, validTo: "99" } }, /credential expired/],
    ["threshold above guardian count", { credential: { ...facts().credential!, threshold: 4 } }, /disclosure threshold/],
    ["no guardians", { credential: { ...facts().credential!, guardianIds: [] } }, /disclosure threshold/],
    ["unreadable card", { card: { error: "timeout" } }, /card unusable/],
  ];
  for (const [name, over, why] of attacks) {
    it(`attack: ${name} is refused, and an existing mark is revoked`, () => {
      const fresh = decide(facts(over), false, NOW);
      expect(fresh.action).toBe("none");
      const existing = decide(facts(over), true, NOW);
      expect(existing.action).toBe("revoke");
      expect(existing.action === "revoke" ? existing.reasons.join("; ") : "").toMatch(why);
    });
  }
});

describe("evidence", () => {
  const ctx = {
    concordiumNetwork: "ccd:4221332d34e1694168c2a0c0b3fd0f27",
    cis8004: "12802,0",
    cis8: "12801,0",
    baseChainId: 84532,
    identityRegistry: "0x8004A818BFB912233c491871b3d84c89A494BD9e",
    block: { height: 51033846, hash: "9ee58e" },
  };
  it("hash is stable regardless of key order", () => {
    const e = buildEvidence(facts(), ctx, G_ADDR, 4471);
    const reverseKeys = (v: unknown): unknown =>
      Array.isArray(v)
        ? v.map(reverseKeys)
        : v && typeof v === "object"
          ? Object.fromEntries(Object.entries(v as Record<string, unknown>).reverse().map(([k, x]) => [k, reverseKeys(x)]))
          : v;
    const shuffled = reverseKeys(e) as typeof e;
    expect(Object.keys(shuffled)[0]).not.toBe(Object.keys(e)[0]);
    expect(evidenceHash(shuffled)).toBe(evidenceHash(e));
    expect(canonicalize({ b: 1, a: [2, { d: 3, c: 4 }] })).toBe('{"a":[2,{"c":4,"d":3}],"b":1}');
  });
  it("contains no personal attributes, only the allowed fields", () => {
    const e = buildEvidence(facts(), ctx, G_ADDR, 4471);
    expect(Object.keys(e.marks).sort()).toEqual(["fleetSize", "guardians", "idp", "threshold", "validTo"]);
    const text = canonicalize(e);
    for (const pii of ["firstName", "lastName", "dob", "nationality", "idDocNo", "taxIdNo", "countryOfResidence"]) {
      expect(text).not.toContain(pii);
    }
  });
  it("refuses to build evidence from failed facts", () => {
    expect(() => buildEvidence(facts({ credential: null }), ctx, G_ADDR, 4471)).toThrow();
  });
});
