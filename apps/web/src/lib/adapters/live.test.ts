import { afterEach, describe, expect, it, vi } from "vitest";
import { liveAdapter } from "./live";

const goodReport = {
  status: "answerable",
  agent: { erc8004Id: 1, name: "Ledgerline", description: "Bookkeeping", owner: "0x21fded74c901129977b8e28c2588595163e1e235", chainName: "Base Sepolia", chainId: 84532 },
  concordium: { badge: "Rt4xHc8mQa2ZpVn6Wk3Ys", tokenId: 1307, ownerAccount: "4F8kqLzRx2Vb9TmNwUe6JhD3sPaYcG7XoK1nBtQvM5iE2rHfWj" },
  marks: {
    owner: { fleetSize: 1 },
    verifiedBy: { idpId: 3, name: "Digital Trust Solutions", short: "DTS" },
    traceable: { guardianIds: [1, 2, 3], threshold: 2 },
    validTo: { yearMonth: "2030-12" },
  },
  base: { feedbackTx: "0x" + "ab".repeat(32), feedbackIndex: 1, writtenAt: "2026-11-21T10:00:00Z" },
  evidence: { uri: "https://attester.example/evidence/0x" + "cd".repeat(32) + ".json", sha256: "0x" + "cd".repeat(32) },
  sample: false,
};

function serve(routes: Record<string, { status: number; body: unknown }>) {
  vi.stubGlobal("fetch", async (url: string) => {
    const path = new URL(url).pathname;
    const r = routes[path] ?? { status: 404, body: { data: null, error: "not found" } };
    return new Response(JSON.stringify(r.body), { status: r.status });
  });
}
afterEach(() => vi.unstubAllGlobals());

const live = liveAdapter("https://attester.example");

describe("live adapter", () => {
  it("renders a valid attester report", async () => {
    serve({ "/v1/agents/1": { status: 200, body: { data: goodReport, error: null } } });
    const r = await live.getReport("1");
    expect(r.ok && r.data.status).toBe("answerable");
  });

  // Attack: a compromised attester tries to inject a script link into the page.
  it("attack: refuses a javascript: evidence link", async () => {
    const evil = { ...goodReport, evidence: { uri: "javascript:alert(document.cookie)", sha256: goodReport.evidence.sha256 } };
    serve({ "/v1/agents/1": { status: 200, body: { data: evil, error: null } } });
    const r = await live.getReport("1");
    expect(r.ok).toBe(false);
  });

  it("attack: refuses non-hex transaction hashes used in explorer links", async () => {
    const evil = { ...goodReport, base: { ...goodReport.base, feedbackTx: "0x../../phish" } };
    serve({ "/v1/agents/1": { status: 200, body: { data: evil, error: null } } });
    expect((await live.getReport("1")).ok).toBe(false);
  });

  it("refuses oversized strings and sample data claiming to be live", async () => {
    serve({ "/v1/agents/1": { status: 200, body: { data: { ...goodReport, agent: { ...goodReport.agent, name: "x".repeat(500) } }, error: null } } });
    expect((await live.getReport("1")).ok).toBe(false);
    serve({ "/v1/agents/1": { status: 200, body: { data: { ...goodReport, sample: true }, error: null } } });
    expect((await live.getReport("1")).ok).toBe(false);
  });

  it("maps 404 and 429 to clear messages, and rejects junk queries before any request", async () => {
    serve({ "/v1/agents/7": { status: 429, body: { data: null, error: "rate limited" } } });
    const limited = await live.getReport("7");
    expect(!limited.ok && limited.error.message).toMatch(/Too many checks/);
    serve({});
    const missing = await live.getReport("5");
    expect(!missing.ok && missing.error.code).toBe("NOT_FOUND");
    const junk = await live.getReport("<script>");
    expect(!junk.ok && junk.error.code).toBe("INVALID_INPUT");
  });

  it("resolves an 0x address through the marked-agents list", async () => {
    serve({
      "/marks": { status: 200, body: { data: [{ erc8004AgentId: 1, boundKey: goodReport.agent.owner, badge: "Rt4xHc8mQa2ZpVn6Wk3Ys" }], error: null } },
      "/v1/agents/1": { status: 200, body: { data: goodReport, error: null } },
    });
    const r = await live.getReport(goodReport.agent.owner.toUpperCase().replace("0X", "0x"));
    expect(r.ok && r.data.agent.erc8004Id).toBe(1);
  });
});

describe("sleeping attester", () => {
  it("retries once when the host's proxy answers 503 while waking, then succeeds", async () => {
    let calls = 0;
    vi.stubGlobal("fetch", async () => {
      calls++;
      return calls === 1
        ? new Response("starting", { status: 503 })
        : new Response(JSON.stringify({ data: goodReport, error: null }), { status: 200 });
    });
    const r = await live.getReport("1");
    expect(r.ok).toBe(true);
    expect(calls).toBe(2);
  });
  it("gives up after the second attempt with a clear message", async () => {
    let calls = 0;
    vi.stubGlobal("fetch", async () => {
      calls++;
      throw new TypeError("fetch failed");
    });
    const r = await live.getReport("1");
    expect(!r.ok && r.error.code).toBe("NETWORK");
    expect(calls).toBe(2);
  });
});

describe("attester restarting", () => {
  it("says so on 503 instead of showing a verdict", async () => {
    const { liveAdapter } = await import("./live");
    const { vi } = await import("vitest");
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ data: null, error: "starting" }), { status: 503 }));
    const r = await liveAdapter("https://att.example").getReport("10961");
    expect(!r.ok && r.error.message).toContain("re-reading its marks");
    vi.unstubAllGlobals();
  });
});
