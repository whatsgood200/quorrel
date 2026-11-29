import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Interface, zeroPadValue } from "ethers";
import { describe, expect, it } from "vitest";
import { buildReport, NotReadyError, type ReportDeps } from "../src/api/report.js";
import { buildApp, type HealthState } from "../src/api/server.js";
import { evidenceHash, type Evidence } from "../src/core/evidence.js";
import type { BaseReader } from "../src/sources/base.js";
import { readOurMarksBlockscout } from "../src/sources/markLog.js";
import { Store } from "../src/state/store.js";

const REG = "0x8004B663056A597Dffe9eCcC1965A193B7388713";
const VAL = "0x7c03830f5f883fa3061dc2a6c763f798d0cd6dae";
const OWNER = "0xadc09cc01afa8ef87a91e15bacc69db83935bd81";
const iface = new Interface([
  "event NewFeedback(uint256 indexed agentId, address indexed clientAddress, uint64 feedbackIndex, int128 value, uint8 valueDecimals, string indexed indexedTag1, string tag1, string tag2, string endpoint, string feedbackURI, bytes32 feedbackHash)",
  "event FeedbackRevoked(uint256 indexed agentId, address indexed clientAddress, uint64 indexed feedbackIndex)",
]);
const hex = (n: number) => "0x" + n.toString(16);

function row(kind: "mark" | "revoke", block: number, index: number, logIndex = 0) {
  const ev = kind === "mark" ? iface.getEvent("NewFeedback")! : iface.getEvent("FeedbackRevoked")!;
  const args =
    kind === "mark"
      ? [10961, VAL, index, 100, 0, "quorrel/answerable", "quorrel/answerable", OWNER, "", "data:application/json;base64,e30=", "0x" + "11".repeat(32)]
      : [10961, VAL, index];
  const { topics, data } = iface.encodeEventLog(ev, args);
  return { topics, data, transactionHash: "0x" + String(block).padStart(64, "0"), blockNumber: hex(block), timeStamp: hex(1795896015 + block), logIndex: hex(logIndex) };
}

/** A fetch stub answering Blockscout's getLogs by topic0, in pages of up to 1,000. */
function blockscout(marks: unknown[], revokes: unknown[]) {
  const calls: string[] = [];
  const f = (async (url: string) => {
    calls.push(url);
    const isMark = url.includes(iface.getEvent("NewFeedback")!.topicHash);
    const rows = isMark ? marks : revokes;
    return new Response(JSON.stringify(rows.length ? { status: "1", message: "OK", result: rows } : { status: "0", message: "No logs found", result: [] }));
  }) as unknown as typeof fetch;
  return { f, calls };
}

describe("readOurMarksBlockscout", () => {
  it("reads our marks and revocations in chain order with timestamps, filtering by our validator", async () => {
    const { f, calls } = blockscout([row("mark", 64870734, 1), row("mark", 65029495, 2)], [row("revoke", 65029463, 1)]);
    const r = await readOurMarksBlockscout("https://bs.example/api", REG, VAL, 64673261, f);
    expect(r.marks.map((m) => [m.agentId, Number(m.index), m.tag2.toLowerCase()])).toEqual([[10961, 1, OWNER], [10961, 2, OWNER]]);
    expect(r.revokes.map((x) => Number(x.index))).toEqual([1]);
    expect(r.marks[0].at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(r.scannedTo).toBe(65029495);
    expect(calls).toHaveLength(2);
    expect(calls.every((u) => u.includes(`topic2=${zeroPadValue(VAL, 32)}`))).toBe(true);
  });

  it("treats 'No logs found' as empty, and fails loudly on any other error so the RPC scan takes over", async () => {
    const { f } = blockscout([], []);
    expect(await readOurMarksBlockscout("https://bs.example/api", REG, VAL, 1, f)).toMatchObject({ marks: [], revokes: [] });
    const limited = (async () => new Response(JSON.stringify({ status: "0", message: "Too many requests" }))) as unknown as typeof fetch;
    await expect(readOurMarksBlockscout("https://bs.example/api", REG, VAL, 1, limited)).rejects.toThrow(/Too many requests/);
  });

  it("follows pages of 1,000 and drops the overlap", async () => {
    const page1 = Array.from({ length: 1000 }, (_, i) => row("mark", 100 + i, i + 1));
    let n = 0;
    const f = (async (url: string) => {
      if (!url.includes(iface.getEvent("NewFeedback")!.topicHash)) return new Response(JSON.stringify({ status: "0", message: "No logs found" }));
      n++;
      return new Response(JSON.stringify({ status: "1", message: "OK", result: n === 1 ? page1 : [page1[999], row("mark", 2000, 1001)] }));
    }) as unknown as typeof fetch;
    const r = await readOurMarksBlockscout("https://bs.example/api", REG, VAL, 1, f);
    expect(r.marks).toHaveLength(1001);
  });
});

describe("report while the attester rebuilds", () => {
  const evidence = {
    schema: "quorrel/evidence/v1",
    network: { concordium: "ccd:t", base: 84532 },
    concordium: { cis8004: "12802,0", cis8: "12801,0", tokenId: 1561, badge: "JyP9UMnid3x7mKFDLRFZ2", ownerAccount: "3RVKKr", cardSha256: "ab" },
    base: { identityRegistry: "0x8004", erc8004AgentId: 10961, boundKey: OWNER },
    marks: { fleetSize: 1, idp: { id: 0, name: "Concordium testnet IP" }, guardians: [1, 2, 3], threshold: 2, validTo: "203611" },
    checkedAtBlock: { height: 1, hash: "cd" },
  } as Evidence;

  const deps = (opts: { recordIndex?: number; recovering: boolean }): ReportDeps => {
    const store = new Store(join(mkdtempSync(join(tmpdir(), "q-")), "s.json"));
    if (opts.recordIndex !== undefined) {
      const h = evidenceHash(evidence);
      store.state.evidence[h] = evidence;
      store.state.marks["1561"] = { tokenId: 1561, erc8004AgentId: 10961, boundKey: OWNER, feedbackIndex: String(opts.recordIndex), evidenceHash: h, txHash: "0xabc", markedAt: "2026-11-29T04:50:00Z" };
    }
    const base = {
      ownerOf: async () => OWNER,
      tokenURI: async () => null,
      activeMark: async () => ({ index: BigInt(2), boundKey: OWNER }),
    } as unknown as BaseReader;
    return { base, store, validator: VAL, publicUrl: "https://att.example", chainId: 84532, recovering: () => opts.recovering };
  };

  it("never says 'not answerable' for an agent the chain says is answerable while records are rebuilding", async () => {
    await expect(buildReport(10961, deps({ recovering: true }))).rejects.toBeInstanceOf(NotReadyError);
  });
  it("refuses to show evidence from a record for a different mark than the live one", async () => {
    await expect(buildReport(10961, deps({ recordIndex: 1, recovering: false }))).rejects.toBeInstanceOf(NotReadyError);
  });
  it("reports answerable with its marks once the record matches the live mark", async () => {
    const r = await buildReport(10961, deps({ recordIndex: 2, recovering: false }));
    expect(r).toMatchObject({ status: "answerable", marks: { owner: { fleetSize: 1 } }, base: { feedbackIndex: 2 } });
  });
  it("answers 503 with retry-after while rebuilding, so the site waits instead of showing a wrong verdict", async () => {
    const d = deps({ recovering: true });
    const app = buildApp({
      health: () => ({}) as HealthState,
      store: d.store,
      report: (id) => buildReport(id, d),
      deepCheck: async () => ({}),
      payment: null,
      clientIp: { mode: "header", name: "x-test-ip" },
    });
    const res = await app.request("/v1/agents/10961", { headers: { "x-test-ip": "4.4.4.4" } });
    expect(res.status).toBe(503);
    expect(res.headers.get("retry-after")).toBe("20");
  });
});
