import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sha256 } from "@noble/hashes/sha2";
import { describe, expect, it } from "vitest";
import { canonicalize, evidenceHash, fromDataUri, MAX_EVIDENCE_BYTES, toDataUri, type Evidence } from "../src/core/evidence.js";
import { recoverFromLogs, type FeedbackLog } from "../src/state/recover.js";
import { Store } from "../src/state/store.js";

const KEY = "0x7e5f4552091a69125d5dfcb7b8c2659029395bdf";
const TAG = "quorrel/answerable";

const ev = (agentId = 4471, tokenId = 1307, boundKey = KEY): Evidence => ({
  schema: "quorrel/evidence/v1",
  network: { concordium: "ccd:4221332d34e1694168c2a0c0b3fd0f27", base: 84532 },
  concordium: { cis8004: "12802,0", cis8: "12801,0", tokenId, badge: "Rt4xHc8mQa2ZpVn6Wk3Ys", ownerAccount: "4F8kqLzRx2Vb9TmNwUe6JhD3sPaYcG7XoK1nBtQvM5iE2rHfWj", cardSha256: "ab".repeat(32) },
  base: { identityRegistry: "0x8004a818bfb912233c491871b3d84c89a494bd9e", erc8004AgentId: agentId, boundKey },
  marks: { fleetSize: 1, idp: { id: 3, name: "Digital Trust Solutions TestNet" }, guardians: [1, 2, 3], threshold: 2, validTo: "203012" },
  checkedAtBlock: { height: 51033846, hash: "9e".repeat(32) },
});

const log = (e: Evidence, index: bigint, over: Partial<FeedbackLog> = {}): FeedbackLog => ({
  agentId: e.base.erc8004AgentId,
  index,
  value: 100n,
  decimals: 0,
  tag1: TAG,
  tag2: e.base.boundKey,
  feedbackURI: toDataUri(e),
  feedbackHash: evidenceHash(e),
  txHash: `0xmark${index}`,
  at: "2026-11-21T10:00:00.000Z",
  ...over,
});

const store = () => new Store(join(mkdtempSync(join(tmpdir(), "q-")), "s.json"));

describe("evidence on chain (data URI)", () => {
  it("round-trips and the bytes hash to the feedbackHash", () => {
    const e = ev();
    expect(fromDataUri(toDataUri(e), evidenceHash(e))).toEqual(e);
    expect(toDataUri(e).length).toBeLessThan(1200); // a few hundred bytes of event data per mark
  });
  it("attack: refuses evidence that does not hash to the feedbackHash", () => {
    expect(fromDataUri(toDataUri(ev()), evidenceHash(ev(9999)))).toBeNull();
  });
  it("attack: refuses non-canonical bytes even if the hash matches them", () => {
    const pretty = new TextEncoder().encode(JSON.stringify(ev(), null, 2));
    const uri = "data:application/json;base64," + Buffer.from(pretty).toString("base64");
    const hash = "0x" + Buffer.from(sha256(pretty)).toString("hex");
    expect(fromDataUri(uri, hash)).toBeNull();
  });
  it("refuses wrong prefixes, oversized payloads and junk", () => {
    const e = ev();
    expect(fromDataUri(toDataUri(e).replace("data:application/json", "data:text/html"), evidenceHash(e))).toBeNull();
    expect(fromDataUri("data:application/json;base64," + "A".repeat(MAX_EVIDENCE_BYTES * 2), evidenceHash(e))).toBeNull();
    expect(fromDataUri("https://evil.example/e.json", evidenceHash(e))).toBeNull();
    expect(canonicalize(e).length).toBeLessThan(MAX_EVIDENCE_BYTES);
  });
});

describe("recover state from our marks on Base", () => {
  it("restores an active mark with its evidence", () => {
    const s = store();
    const e = ev();
    expect(recoverFromLogs(s, TAG, [log(e, 1n)], [])).toEqual({ marks: 1, revoked: 0 });
    expect(s.markFor(1307)?.erc8004AgentId).toBe(4471);
    expect(s.state.evidence[evidenceHash(e)]).toEqual(e);
  });
  it("only the latest mark per agent counts (as in QuorrelGate)", () => {
    const s = store();
    const older = ev(4471, 1000);
    const newer = ev(4471, 1307);
    recoverFromLogs(s, TAG, [log(newer, 2n), log(older, 1n)], []);
    expect(s.markFor(1307)).toBeDefined();
    expect(s.markFor(1000)).toBeUndefined();
  });
  it("a revoked latest mark becomes history, not a mark", () => {
    const s = store();
    recoverFromLogs(s, TAG, [log(ev(), 1n)], [{ agentId: 4471, index: 1n, txHash: "0xrevoke", at: "2026-11-22T00:00:00.000Z" }]);
    expect(s.markFor(1307)).toBeUndefined();
    expect(s.lastRevocationOf(4471)?.revokeTx).toBe("0xrevoke");
  });
  it("attack: forged or mismatched evidence in a log is ignored", () => {
    const s = store();
    const e = ev();
    const forged = [
      log(e, 1n, { feedbackHash: evidenceHash(ev(1)) }), // hash does not match bytes
      log(ev(5000), 1n, { agentId: 6000 }), // evidence names another agent
      log(ev(7000), 1n, { tag2: "0x000000000000000000000000000000000000dead" }), // evidence names another key
      log(ev(8000), 1n, { tag1: "something-else" }), // not our tag
      log(ev(8001), 1n, { value: 99n }), // not a mark value
    ];
    expect(recoverFromLogs(s, TAG, forged, [])).toEqual({ marks: 0, revoked: 0 });
    expect(Object.keys(s.state.evidence)).toHaveLength(0);
  });
  it("keeps existing local records and is idempotent", () => {
    const s = store();
    const e = ev();
    recoverFromLogs(s, TAG, [log(e, 1n)], []);
    s.state.marks["1307"].markedAt = "local";
    expect(recoverFromLogs(s, TAG, [log(e, 1n)], [])).toEqual({ marks: 0, revoked: 0 });
    expect(s.markFor(1307)?.markedAt).toBe("local");
  });
});
