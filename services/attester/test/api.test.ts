import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sha256 } from "@noble/hashes/sha2";
import { bytesToHex } from "@noble/hashes/utils";
import { describe, expect, it } from "vitest";
import type { AgentReport } from "../src/api/report.js";
import { buildApp, parseClientIpSource, rightmostForwardedFor, type HealthState } from "../src/api/server.js";
import { canonicalize, evidenceHash, type Evidence } from "../src/core/evidence.js";
import { Store } from "../src/state/store.js";

const health: HealthState = {
  startedAt: "x", mode: "dry-run", validator: "0x0", issuancePaused: false, balanceLow: false,
  paymentsConfigured: false, lastPollAt: null, lastSweepAt: null, lastError: null,
};

const evidence: Evidence = {
  schema: "quorrel/evidence/v1",
  network: { concordium: "ccd:t", base: 84532 },
  concordium: { cis8004: "12802,0", cis8: "12801,0", tokenId: 1307, badge: "Rt4x", ownerAccount: "4F8k", cardSha256: "ab" },
  base: { identityRegistry: "0x8004", erc8004AgentId: 4471, boundKey: "0x7e5f" },
  marks: { fleetSize: 1, idp: { id: 3, name: "DTS" }, guardians: [1, 2, 3], threshold: 2, validTo: "203012" },
  checkedAtBlock: { height: 1, hash: "cd" },
};

function app(over: { report?: (id: number) => Promise<AgentReport | null>; payment?: Parameters<typeof buildApp>[0]["payment"] } = {}) {
  const store = new Store(join(mkdtempSync(join(tmpdir(), "q-")), "s.json"));
  store.state.evidence[evidenceHash(evidence)] = evidence;
  let calls = 0;
  const a = buildApp({
    health: () => health,
    store,
    report: over.report ?? (async (id) => (id === 4471 ? ({ status: "not_answerable", agent: { erc8004Id: id } } as AgentReport) : null)),
    deepCheck: async () => {
      calls++;
      return { secret: "paid content" };
    },
    payment: over.payment ?? null,
    clientIp: { mode: "header", name: "x-test-ip" },
  });
  return { a, calls: () => calls };
}

const get = (a: ReturnType<typeof app>["a"], path: string, ip = "1.1.1.1") => a.request(path, { headers: { "x-test-ip": ip } });

describe("public API", () => {
  it("serves evidence whose bytes hash to the feedbackHash written on Base", async () => {
    const { a } = app();
    const h = evidenceHash(evidence);
    const res = await get(a, `/evidence/${h}.json`);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("immutable");
    const body = await res.text();
    expect(body).toBe(canonicalize(evidence));
    expect("0x" + bytesToHex(sha256(new TextEncoder().encode(body)))).toBe(h);
  });

  it("refuses path tricks on the evidence route", async () => {
    const { a } = app();
    for (const p of ["/evidence/..%2F..%2Fetc%2Fpasswd", "/evidence/0xABC.json", "/evidence/" + "0".repeat(64) + ".json"]) {
      expect((await get(a, p)).status).toBe(404);
    }
  });

  it("validates agent ids and returns 404 for unknown agents", async () => {
    const { a } = app();
    expect((await get(a, "/v1/agents/abc")).status).toBe(400);
    expect((await get(a, "/v1/agents/-1")).status).toBe(400);
    expect((await get(a, "/v1/agents/9999999999999999")).status).toBe(400);
    expect((await get(a, "/v1/agents/5")).status).toBe(404);
    const ok = await get(a, "/v1/agents/4471");
    expect(ok.status).toBe(200);
    expect(ok.headers.get("cache-control")).toContain("s-maxage=30");
  });

  it("caches reports for 30 seconds so floods do not reach the chain", async () => {
    let reads = 0;
    const { a } = app({ report: async (id) => { reads++; return { status: "not_answerable", agent: { erc8004Id: id } } as AgentReport; } });
    for (let i = 0; i < 5; i++) await get(a, "/v1/agents/4471", `10.0.0.${i}`);
    expect(reads).toBe(1);
  });

  // Attack: get the paid deep check for free when payments are not configured.
  it("attack: deep check is never served unpaid when payments are not configured", async () => {
    const { a, calls } = app();
    const res = await get(a, "/v1/deep-check/4471");
    expect(res.status).toBe(503);
    expect(calls()).toBe(0);
  });

  // The paywall runs before the handler: if it answers 402, the handler never runs.
  it("attack: deep check handler never runs when the paywall refuses", async () => {
    const { a, calls } = app({ payment: async (c) => c.json({ error: "payment required" }, 402) });
    const res = await get(a, "/v1/deep-check/4471");
    expect(res.status).toBe(402);
    expect(calls()).toBe(0);
  });

  it("rate limits each client to 10 requests per 10 s, and deep checks to 5 per minute", async () => {
    const { a } = app({ payment: async (_c, next) => next() });
    const codes: number[] = [];
    for (let i = 0; i < 12; i++) codes.push((await get(a, "/healthz", "9.9.9.9")).status);
    expect(codes.slice(0, 10).every((c) => c === 200)).toBe(true);
    expect(codes.slice(10)).toEqual([429, 429]);
    expect((await get(a, "/healthz", "8.8.8.8")).status).toBe(200); // other clients unaffected
    const deep: number[] = [];
    for (let i = 0; i < 6; i++) deep.push((await get(a, "/v1/deep-check/4471", "7.7.7.7")).status);
    expect(deep).toEqual([200, 200, 200, 200, 200, 429]);
  });

  it("refuses writes and unknown routes with the standard shape", async () => {
    const { a } = app();
    const post = await a.request("/marks", { method: "POST", headers: { "x-test-ip": "2.2.2.2" } });
    expect(post.status).toBe(404);
    expect(await post.json()).toEqual({ data: null, error: "not found" });
  });
});

describe("client IP source", () => {
  it("parses the allowed forms and refuses anything else", () => {
    expect(parseClientIpSource(undefined)).toEqual({ mode: "socket" });
    expect(parseClientIpSource("xff-rightmost")).toEqual({ mode: "xff-rightmost" });
    expect(parseClientIpSource("header:Fly-Client-IP")).toEqual({ mode: "header", name: "fly-client-ip" });
    expect(() => parseClientIpSource("header:x y")).toThrow();
    expect(() => parseClientIpSource("trust-everything")).toThrow();
  });
  // Attack: a client prepends its own X-Forwarded-For to pose as many addresses; only the proxy's last entry counts.
  it("attack: client-supplied X-Forwarded-For entries are ignored in xff-rightmost mode", () => {
    expect(rightmostForwardedFor("6.6.6.6, 7.7.7.7, 203.0.113.9")).toBe("203.0.113.9");
    expect(rightmostForwardedFor(" 203.0.113.9 ")).toBe("203.0.113.9");
    expect(rightmostForwardedFor(undefined)).toBeUndefined();
    expect(rightmostForwardedFor("x".repeat(100))).toBeUndefined();
  });
  it("the diagnostics route does not exist unless enabled", async () => {
    const { a } = app();
    expect((await get(a, "/diag/headers")).status).toBe(404);
  });
});

describe("registration text", () => {
  it("cuts long descriptions at a word boundary with an ellipsis", async () => {
    const { readRegistration } = await import("../src/api/report.js");
    const long = "Corgent re-runs or cross-checks results " + "word ".repeat(80);
    const uri = "data:application/json," + encodeURIComponent(JSON.stringify({ name: "Corgent", description: long }));
    const r = await readRegistration(uri);
    expect(r.description.length).toBeLessThanOrEqual(280);
    expect(r.description.endsWith("…")).toBe(true);
    expect(r.description).not.toMatch(/\s…$/);
  });
  it("strips control characters and falls back on junk", async () => {
    const { readRegistration } = await import("../src/api/report.js");
    const r = await readRegistration("data:application/json," + encodeURIComponent(JSON.stringify({ name: "a\u0000b\nc" })));
    expect(r.name).toBe("a b c");
    expect((await readRegistration("data:application/json,{not json")).name).toBe("Unnamed agent");
    expect((await readRegistration(null)).name).toBe("Unnamed agent");
  });
});

describe("withPublicOrigin", () => {
  it("gives requests for our public host the public scheme, and leaves other hosts alone", async () => {
    const { withPublicOrigin } = await import("../src/api/server.js");
    const seen: string[] = [];
    const f = withPublicOrigin(async (req: Request) => (seen.push(req.url), new Response("ok")), "https://quorrel-attester.onrender.com");
    await f(new Request("http://quorrel-attester.onrender.com/v1/deep-check/1"), {});
    await f(new Request("http://localhost:8787/healthz"), {});
    await f(new Request("https://quorrel-attester.onrender.com/marks"), {});
    expect(seen).toEqual([
      "https://quorrel-attester.onrender.com/v1/deep-check/1",
      "http://localhost:8787/healthz",
      "https://quorrel-attester.onrender.com/marks",
    ]);
  });
  it("keeps the method and body of a rewritten POST", async () => {
    const { withPublicOrigin } = await import("../src/api/server.js");
    let got = "";
    const f = withPublicOrigin(async (req: Request) => ((got = `${req.method} ${req.url} ${await req.text()}`), new Response("ok")), "https://att.example");
    await f(new Request("http://att.example/mcp", { method: "POST", body: '{"a":1}' }), {});
    expect(got).toBe('POST https://att.example/mcp {"a":1}');
  });
});
