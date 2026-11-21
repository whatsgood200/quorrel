import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { erc8004IdFromCard } from "../src/core/card.js";
import type { Facts } from "../src/core/types.js";
import { reconcile, type ReconcileDeps } from "../src/reconcile.js";
import type { ActiveMark } from "../src/sources/base.js";
import type { MarkWriter } from "../src/sources/writer.js";
import { Store } from "../src/state/store.js";

const G = "0479be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8";
const G_ADDR = "0x7e5f4552091a69125d5dfcb7b8c2659029395bdf";
const REG = "eip155:84532:0x8004A818BFB912233c491871b3d84c89A494BD9e";
const OWNER = "4F8kqLzRx2Vb9TmNwUe6JhD3sPaYcG7XoK1nBtQvM5iE2rHfWj";
const ETH = 10n ** 18n;

function facts(agentId = 4471, over: Partial<Facts> = {}): Facts {
  const card = erc8004IdFromCard(new TextEncoder().encode(JSON.stringify({ registrations: [{ agentId, agentRegistry: REG }] })), REG);
  return {
    agent: {
      tokenId: 1307, badge: "Rt4x", ownerAccount: OWNER, agentUri: "https://x/card.json",
      metadataHashHex: "error" in card ? null : card.sha256, status: "Active",
      externalReference: { kind: "Cis8", namespace: "eip155:84532", keyType: "secp256k1-uncompressed", publicKeyHex: G },
    },
    keyOwner: OWNER, card, baseOwner: G_ADDR,
    credential: { ipIdentity: 3, idpName: "DTS", guardianIds: [1, 2, 3], threshold: 2, validTo: "203012" },
    fleetSize: 1,
    ...over,
  };
}

/** A fake chain: marks per ERC-8004 agent, and a writer that records calls. */
function world() {
  const marks = new Map<number, ActiveMark>();
  const calls: string[] = [];
  let next = 1n;
  const writer: MarkWriter = {
    mode: "live",
    address: "0xvalidator",
    balanceWei: async () => 1n * ETH,
    estimateMarkCostWei: async () => 10n ** 14n,
    mark: async (agentId, boundKey) => {
      const index = next++;
      marks.set(agentId, { index, boundKey });
      calls.push(`mark ${agentId}`);
      return { txHash: `0xmark${agentId}`, feedbackIndex: index, costWei: 10n ** 14n };
    },
    revoke: async (agentId) => {
      marks.delete(agentId);
      calls.push(`revoke ${agentId}`);
      return { txHash: `0xrevoke${agentId}`, costWei: 10n ** 13n };
    },
  };
  return { marks, calls, writer };
}

function deps(w: ReturnType<typeof world>, f: () => Facts, over: Partial<ReconcileDeps> = {}): ReconcileDeps {
  return {
    gatherFacts: async () => f(),
    activeMark: async (id) => w.marks.get(id) ?? null,
    blockRef: async () => ({ height: 1, hash: "ab" }),
    writer: w.writer,
    store: new Store(join(mkdtempSync(join(tmpdir(), "q-")), "state.json")),
    limits: { perOwnerDaily: 5, dailyBudgetWei: ETH / 10n, revocationReserveWei: ETH / 100n },
    evidenceCtx: { concordiumNetwork: "ccd:t", cis8004: "12802,0", cis8: "12801,0", baseChainId: 84532, identityRegistry: "0x8004A818BFB912233c491871b3d84c89A494BD9e" },
    publicUrl: "https://attester.example",
    now: () => new Date("2026-11-21T10:00:00Z"),
    ...over,
  };
}

describe("reconcile", () => {
  it("marks a valid agent once, then leaves it alone", async () => {
    const w = world();
    const d = deps(w, () => facts());
    expect((await reconcile(1307, d)).action).toBe("marked");
    expect((await reconcile(1307, d)).action).toBe("unchanged");
    expect(w.calls).toEqual(["mark 4471"]);
    const rec = d.store.markFor(1307)!;
    expect(d.store.state.evidence[rec.evidenceHash]).toBeDefined(); // evidence published before the mark
  });

  // Attack: break the card after being marked, hoping the attester loses track of the mark.
  it("attack: a card broken after marking still gets the mark revoked", async () => {
    const w = world();
    let f = facts();
    const d = deps(w, () => f);
    await reconcile(1307, d);
    f = facts(4471, { card: { error: "HTTP 404" } });
    const out = await reconcile(1307, d);
    expect(out.action).toBe("revoked");
    expect(w.marks.has(4471)).toBe(false);
  });

  // Attack: switch the card to point at another ERC-8004 agent, hoping the old mark stays and a new one is added.
  it("attack: switching the card to another agent revokes the old mark first", async () => {
    const w = world();
    let f = facts(4471);
    const d = deps(w, () => f);
    await reconcile(1307, d);
    f = facts(5000);
    expect((await reconcile(1307, d)).action).toBe("revoked");
    expect((await reconcile(1307, d)).action).toBe("marked");
    expect(w.calls).toEqual(["mark 4471", "revoke 4471", "mark 5000"]);
  });

  it("revokes when the owner revokes on Concordium", async () => {
    const w = world();
    let f = facts();
    const d = deps(w, () => f);
    await reconcile(1307, d);
    f = facts(4471, { agent: { ...facts().agent, status: "Revoked" } });
    const out = await reconcile(1307, d);
    expect(out.action).toBe("revoked");
    expect(out.action === "revoked" && out.reasons.join()).toMatch(/revoked on Concordium/);
  });

  it("recovers a mark after state loss so it can still be revoked", async () => {
    const w = world();
    let f = facts();
    await reconcile(1307, deps(w, () => f)); // first store
    f = facts(4471, { credential: { ...facts().credential!, validTo: "202601" } });
    const fresh = deps(w, () => f); // a new, empty store
    expect((await reconcile(1307, fresh)).action).toBe("revoked");
  });

  it("attack: a second Concordium agent cannot mark the same ERC-8004 agent", async () => {
    const w = world();
    const d = deps(w, () => facts());
    await reconcile(1307, d);
    const out = await reconcile(1308, { ...d, gatherFacts: async () => ({ ...facts(), agent: { ...facts().agent, tokenId: 1308 } }) });
    expect(out.action).not.toBe("marked");
  });

  it("attack: one owner cannot farm more than the daily cap of marks", async () => {
    const w = world();
    const d = deps(w, () => facts(), { limits: { perOwnerDaily: 2, dailyBudgetWei: ETH, revocationReserveWei: 0n } });
    const results: string[] = [];
    for (let i = 0; i < 4; i++) {
      results.push((await reconcile(2000 + i, { ...d, gatherFacts: async () => facts(6000 + i) })).action);
    }
    expect(results).toEqual(["marked", "marked", "refused", "refused"]);
  });

  it("keeps a revocation reserve: issuance stops before the balance can no longer pay for revokes", async () => {
    const w = world();
    w.writer.balanceWei = async () => ETH / 100n; // exactly the reserve
    const d = deps(w, () => facts());
    const out = await reconcile(1307, d);
    expect(out.action).toBe("refused");
    expect(out.action === "refused" && out.reasons.join()).toMatch(/revocation reserve/);
  });

  it("revocation is never blocked by caps", async () => {
    const w = world();
    let f = facts();
    const d = deps(w, () => f);
    await reconcile(1307, d);
    w.writer.balanceWei = async () => 0n;
    d.limits.perOwnerDaily = 0;
    f = facts(4471, { agent: { ...facts().agent, status: "Revoked" } });
    expect((await reconcile(1307, d)).action).toBe("revoked");
  });

  it("read failures change nothing", async () => {
    const w = world();
    const d = deps(w, () => facts());
    await reconcile(1307, d);
    const out = await reconcile(1307, { ...d, gatherFacts: async () => { throw new Error("RPC timeout"); } });
    expect(out.action).toBe("error");
    expect(w.marks.has(4471)).toBe(true);
  });

  it("dry-run reports intent and writes nothing", async () => {
    const w = world();
    const d = deps(w, () => facts());
    const dry = { ...d, writer: { ...w.writer, mode: "dry-run" as const } };
    expect((await reconcile(1307, dry)).action).toBe("would-mark");
    expect(w.calls).toEqual([]);
  });
});
