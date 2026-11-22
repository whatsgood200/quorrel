import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { AgentReport } from "../src/api/report.js";
import { buildApp, type HealthState } from "../src/api/server.js";
import { Store } from "../src/state/store.js";

const health = {} as HealthState;

const answerable: AgentReport = {
  status: "answerable",
  agent: { erc8004Id: 13, name: "Ledger Bot", description: "", owner: "0x7e5f", chainName: "Base Sepolia", chainId: 84532 },
  concordium: { badge: "JyP9TuVfyJhJganGq2W8d", tokenId: 1, ownerAccount: "4F8k" },
  marks: { owner: { fleetSize: 2 }, verifiedBy: { idpId: 0, name: "Concordium testnet IP", short: "CTI" }, traceable: { guardianIds: [1, 2, 3], threshold: 2 }, validTo: { yearMonth: "2030-12" } },
  base: { feedbackTx: "0x" + "ab".repeat(32), feedbackIndex: 1, writtenAt: "2026-11-22T00:00:00Z" },
  sample: false,
};

function app(opts: { payments?: boolean } = {}) {
  let reads = 0;
  const a = buildApp({
    health: () => health,
    store: new Store(join(mkdtempSync(join(tmpdir(), "q-")), "s.json")),
    report: async (id) => {
      reads++;
      return id === 13 ? answerable : null;
    },
    deepCheck: async () => ({}),
    payment: null,
    clientIp: { mode: "header", name: "x-test-ip" },
    mcp: { publicUrl: "https://att.example", paymentsConfigured: opts.payments ?? false, priceMicroCcd: 10_000_000n, gate: null },
  });
  return { a, reads: () => reads };
}

let ip = 0;
async function rpc(a: ReturnType<typeof app>["a"], method: string, params: unknown = {}) {
  const res = await a.request("/mcp", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "x-test-ip": `10.0.0.${++ip % 250}` },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  return { status: res.status, body: (await res.json()) as { result?: any; error?: any } };
}
const call = async (a: ReturnType<typeof app>["a"], name: string, args: unknown) => {
  const r = await rpc(a, "tools/call", { name, arguments: args });
  return { ...r.body.result, parsed: r.body.result?.content?.[0] ? JSON.parse(r.body.result.content[0].text) : null };
};

describe("MCP server", () => {
  it("initializes and lists exactly the three read-only tools", async () => {
    const { a } = app();
    const init = await rpc(a, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } });
    expect(init.status).toBe(200);
    expect(init.body.result.serverInfo.name).toBe("quorrel");
    const list = await rpc(a, "tools/list");
    const tools = list.body.result.tools as { name: string; annotations: { readOnlyHint: boolean } }[];
    expect(tools.map((t) => t.name).sort()).toEqual(["check_agent", "deep_check", "list_marks"]);
    expect(tools.every((t) => t.annotations.readOnlyHint)).toBe(true);
  });

  it("check_agent returns a verdict an agent can act on", async () => {
    const { a } = app();
    const r = await call(a, "check_agent", { agent_id: 13 });
    expect(r.isError).toBeFalsy();
    expect(r.parsed).toMatchObject({ erc8004Id: 13, answerable: true, status: "answerable", marks: { ownerRunsAgents: 2, verifiedBy: "Concordium testnet IP" } });
  });

  it("check_agent reports an unknown agent as an error, and refuses bad ids before reading anything", async () => {
    const { a, reads } = app();
    expect((await call(a, "check_agent", { agent_id: 5 })).isError).toBe(true);
    const before = reads();
    for (const bad of [-1, 1.5, "13", 2 ** 60]) {
      const r = await rpc(a, "tools/call", { name: "check_agent", arguments: { agent_id: bad } });
      expect(r.body.error ?? r.body.result?.isError).toBeTruthy();
    }
    expect(reads()).toBe(before);
  });

  it("shares the 30 s report cache with the HTTP route, so MCP calls cannot flood Base", async () => {
    const { a, reads } = app();
    await call(a, "check_agent", { agent_id: 13 });
    await call(a, "check_agent", { agent_id: 13 });
    await a.request("/v1/agents/13", { headers: { "x-test-ip": "9.9.9.9" } });
    expect(reads()).toBe(1);
  });

  it("deep_check gives the x402 terms and never charges or runs the check itself", async () => {
    const off = await call(app().a, "deep_check", { agent_id: 13 });
    expect(off.parsed).toMatchObject({ available: false, endpoint: "https://att.example/v1/deep-check/13", price: "10 CCD" });
    const on = await call(app({ payments: true }).a, "deep_check", { agent_id: 13 });
    expect(on.parsed.available).toBe(true);
  });

  it("is POST only and refuses oversized requests", async () => {
    const { a } = app();
    expect((await a.request("/mcp", { headers: { "x-test-ip": "8.8.8.8" } })).status).toBe(405);
    const big = await a.request("/mcp", {
      method: "POST",
      headers: { "content-type": "application/json", "content-length": "20000", "x-test-ip": "8.8.8.9" },
      body: "x".repeat(20000),
    });
    expect(big.status).toBe(413);
  });

  it("refuses an oversized body sent without Content-Length (chunked)", async () => {
    const { a } = app();
    const chunk = new TextEncoder().encode("x".repeat(4096));
    let sent = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(ctrl) {
        if (sent++ < 8) ctrl.enqueue(chunk);
        else ctrl.close();
      },
    });
    const req = new Request("http://x/mcp", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "x-test-ip": "8.8.8.10" },
      body,
      duplex: "half",
    } as RequestInit);
    expect(req.headers.get("content-length")).toBeNull();
    expect((await a.request(req)).status).toBe(413);
  });

  it("shares the per-IP rate limit with the rest of the API", async () => {
    const { a } = app();
    const statuses: number[] = [];
    for (let i = 0; i < 12; i++) {
      const res = await a.request("/mcp", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "x-test-ip": "7.7.7.7" },
        body: JSON.stringify({ jsonrpc: "2.0", id: i, method: "tools/list" }),
      });
      statuses.push(res.status);
    }
    expect(statuses.filter((s) => s === 429).length).toBe(2);
  });
});
