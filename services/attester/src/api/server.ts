import { serve, type ServerType } from "@hono/node-server";
import { getConnInfo } from "@hono/node-server/conninfo";
import { Hono, type Context, type MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { canonicalize } from "../core/evidence.js";
import type { Store } from "../state/store.js";
import type { RevokeDemo } from "../demo/revokeDemo.js";
import type { TxStatus } from "../sources/txStatus.js";
import { handleMcp, type McpDeps } from "./mcp.js";
import { NotReadyError, type AgentReport } from "./report.js";

export interface HealthState {
  startedAt: string;
  mode: "live" | "dry-run";
  validator: string;
  /** True until the attester has rebuilt its records from its own marks on Base. */
  recovering: boolean;
  issuancePaused: boolean;
  balanceLow: boolean;
  paymentsConfigured: boolean;
  lastPollAt: string | null;
  lastSweepAt: string | null;
  lastError: string | null;
}

export interface ServerDeps {
  port: number;
  /** The public origin, e.g. https://quorrel-attester.onrender.com. Requests for its host are seen with its scheme. */
  publicOrigin?: string;
  health: () => HealthState;
  store: Store;
  report: (erc8004Id: number) => Promise<AgentReport | null>;
  deepCheck: (erc8004Id: number) => Promise<unknown>;
  /** x402 middleware for the deep-check route, or null when no payment account is configured. */
  payment: MiddlewareHandler | null;
  /** Where the real client IP comes from; see clientIpOf. Default: the socket address. */
  clientIp?: ClientIpSource;
  /** The judge-facing revoke demo on our own demo agent; absent when its keys are not configured. */
  demo?: RevokeDemo;
  /** Status of a Concordium transaction, or null when the node does not know it. */
  txStatus?: (hash: string) => Promise<TxStatus | null>;
  /** MCP server settings; the endpoint is served at POST /mcp when present. */
  mcp?: Omit<McpDeps, "report" | "marks">;
  /** Echo the proxy's client-IP headers at /diag/headers, to find out which one the host sets. Off in normal running. */
  diagHeaders?: boolean;
}

/**
 * - socket: the TCP peer (correct with no proxy; behind a proxy every client shares the proxy's address)
 * - header: a header the host's proxy always overwrites (Fly: fly-client-ip). Never use a header clients can set.
 * - xff-rightmost: the last X-Forwarded-For entry, i.e. the address the host's single proxy hop saw;
 *   entries a client sends itself sit to the left and are ignored.
 */
export type ClientIpSource = { mode: "socket" } | { mode: "header"; name: string } | { mode: "xff-rightmost" };

export function parseClientIpSource(raw: string | undefined): ClientIpSource {
  if (!raw || raw === "socket") return { mode: "socket" };
  if (raw === "xff-rightmost") return { mode: "xff-rightmost" };
  const m = /^header:([a-z0-9-]{1,64})$/i.exec(raw);
  if (m) return { mode: "header", name: m[1].toLowerCase() };
  throw new Error(`CLIENT_IP_SOURCE must be socket, xff-rightmost or header:<name>, got "${raw}"`);
}

export function rightmostForwardedFor(xff: string | undefined): string | undefined {
  const last = xff?.split(",").map((s) => s.trim()).filter(Boolean).pop();
  return last && last.length <= 64 ? last : undefined;
}

const json = (c: Context, status: number, data: unknown, error: string | null = null, cache = "no-store") => {
  c.header("cache-control", cache);
  return c.json({ data, error }, status as 200);
};

/** Fixed-window limiter keyed by client IP. Memory is bounded by clearing when the table grows too large. */
function rateLimit(name: string, max: number, windowMs: number, ipOf: (c: Context) => string): MiddlewareHandler {
  const hits = new Map<string, { start: number; n: number }>();
  return async (c, next) => {
    const key = `${name}:${ipOf(c)}`;
    const now = Date.now();
    const h = hits.get(key);
    if (!h || now - h.start > windowMs) hits.set(key, { start: now, n: 1 });
    else if (++h.n > max) {
      c.header("retry-after", String(Math.ceil((h.start + windowMs - now) / 1000)));
      return json(c, 429, null, "rate limited");
    }
    if (hits.size > 50_000) hits.clear();
    await next();
  };
}

/**
 * Public API. Read-only except that a paid deep check triggers a payment settlement through x402.
 * Nothing here can write a mark. Every response uses { data, error }.
 */
export function buildApp(d: Omit<ServerDeps, "port">): Hono {
  const app = new Hono();
  const socketOf = (c: Context) => {
    try {
      return getConnInfo(c).remote.address ?? "unknown";
    } catch {
      return "unknown"; // no socket (in-process requests in tests)
    }
  };
  const source = d.clientIp ?? { mode: "socket" };
  const ipOf = (c: Context): string => {
    if (source.mode === "header") return c.req.header(source.name)?.slice(0, 64) || socketOf(c);
    if (source.mode === "xff-rightmost") return rightmostForwardedFor(c.req.header("x-forwarded-for")) || socketOf(c);
    return socketOf(c);
  };

  app.use("*", async (c, next) => {
    await next();
    c.header("x-content-type-options", "nosniff");
    c.header("access-control-allow-origin", "*");
    c.header("access-control-expose-headers", "PAYMENT-REQUIRED, PAYMENT-RESPONSE");
  });
  app.use("*", rateLimit("all", 10, 10_000, ipOf));
  // Counts the bytes actually received, so a chunked request without Content-Length cannot send an unbounded body.
  app.use("*", bodyLimit({ maxSize: 16 * 1024, onError: (c) => json(c, 413, null, "request too large") }));
  app.use("/v1/deep-check/*", rateLimit("deep", 5, 60_000, ipOf));
  app.use("/v1/demo/run", rateLimit("demo", 1, 5 * 60_000, ipOf));

  app.get("/healthz", (c) => json(c, 200, { status: "ok", ...d.health() }));

  if (d.diagHeaders) {
    // Temporary: shows what the host's proxy sends, so CLIENT_IP_SOURCE can be set from evidence, not guesswork.
    app.get("/diag/headers", (c) =>
      json(c, 200, {
        socket: socketOf(c),
        xForwardedFor: c.req.header("x-forwarded-for") ?? null,
        xRealIp: c.req.header("x-real-ip") ?? null,
        trueClientIp: c.req.header("true-client-ip") ?? null,
        cfConnectingIp: c.req.header("cf-connecting-ip") ?? null,
        flyClientIp: c.req.header("fly-client-ip") ?? null,
        rateLimitKey: ipOf(c),
      }),
    );
  }

  const marks = () =>
    Object.values(d.store.state.marks).map(({ tokenId, erc8004AgentId, boundKey, txHash, markedAt, evidenceHash }) => ({
      tokenId, erc8004AgentId, boundKey, txHash, markedAt, evidenceHash,
      badge: d.store.state.evidence[evidenceHash]?.concordium.badge ?? null,
    }));
  app.get("/marks", (c) => json(c, 200, marks()));

  app.get("/evidence/:file", (c) => {
    const m = /^(0x[0-9a-f]{64})\.json$/.exec(c.req.param("file"));
    const e = m ? d.store.state.evidence[m[1]] : undefined;
    if (!e) return json(c, 404, null, "no such evidence");
    // Canonical bytes: their SHA-256 is exactly the feedbackHash written on Base. Content-addressed, so immutable.
    c.header("cache-control", "public, max-age=31536000, immutable");
    c.header("content-type", "application/json");
    return c.body(canonicalize(e));
  });

  const agentId = (c: Context): number | null => {
    const raw = c.req.param("id");
    return raw && /^[0-9]{1,15}$/.test(raw) ? Number(raw) : null;
  };

  // Free check: live mark state on Base plus our published evidence. A short cache absorbs floods (shared with MCP).
  const cache = new Map<number, { at: number; body: AgentReport | null }>();
  const cachedReport = async (id: number): Promise<AgentReport | null> => {
    const hit = cache.get(id);
    if (hit && Date.now() - hit.at < 30_000) return hit.body;
    const body = await d.report(id);
    if (cache.size > 5000) cache.clear();
    cache.set(id, { at: Date.now(), body });
    return body;
  };
  app.get("/v1/agents/:id", async (c) => {
    const id = agentId(c);
    if (id === null) return json(c, 400, null, "agent id must be a non-negative integer");
    let report: AgentReport | null;
    try {
      report = await cachedReport(id);
    } catch (e) {
      if (e instanceof NotReadyError) {
        c.header("retry-after", "20");
        return json(c, 503, null, e.message);
      }
      return json(c, 502, null, `could not read Base Sepolia: ${(e as Error).message.slice(0, 120)}`);
    }
    if (!report) return json(c, 404, null, `no ERC-8004 agent ${id} on Base Sepolia`);
    return json(c, 200, report, null, "public, max-age=15, s-maxage=30");
  });

  // MCP for agents: check_agent, deep_check (x402 terms), list_marks. Read-only; shares the limits above.
  if (d.mcp) {
    const mcpDeps: McpDeps = { ...d.mcp, report: cachedReport, marks };
    app.post("/mcp", async (c) => {
      return handleMcp(c.req.raw, mcpDeps);
    });
    app.on(["GET", "DELETE"], "/mcp", (c) => json(c, 405, null, "this MCP endpoint is stateless: POST JSON-RPC only"));
  }

  // Revoke demo: status is public; starting a run is POST only, one per IP per 5 minutes, plus the demo's own
  // global cooldown and daily cap. It only ever touches our own demo agent.
  // Concordium transaction status for the site's wallet flows (read-only; the hash is checked before any node call).
  app.get("/v1/concordium/tx/:hash", async (c) => {
    const hash = c.req.param("hash").toLowerCase();
    if (!/^[0-9a-f]{64}$/.test(hash)) return json(c, 400, null, "a transaction hash is 64 hex characters");
    if (!d.txStatus) return json(c, 503, null, "transaction status is not available on this attester");
    try {
      const s = await d.txStatus(hash);
      return s ? json(c, 200, s) : json(c, 404, null, "the node does not know this transaction (yet)");
    } catch (e) {
      return json(c, 502, null, `could not read Concordium: ${(e as Error).message.slice(0, 120)}`);
    }
  });

  app.get("/v1/demo", (c) => (d.demo ? json(c, 200, { configured: true, ...d.demo.status() }) : json(c, 200, { configured: false })));
  app.post("/v1/demo/run", (c) => {
    if (!d.demo) return json(c, 503, null, "the revoke demo is not configured on this attester");
    const r = d.demo.start();
    return r.ok ? json(c, 202, r.run) : json(c, r.status, null, r.reason);
  });

  // Paid deep check: re-verifies everything live against Concordium right now. Never served unpaid.
  app.use("/v1/deep-check/:id", async (c, next) => {
    if (!d.payment) return json(c, 503, null, "payments are not configured on this attester");
    return d.payment(c, next);
  });
  app.get("/v1/deep-check/:id", async (c) => {
    const id = agentId(c);
    if (id === null) return json(c, 400, null, "agent id must be a non-negative integer");
    try {
      return json(c, 200, await d.deepCheck(id));
    } catch (e) {
      return json(c, 502, null, `live check failed: ${(e as Error).message.slice(0, 120)}`);
    }
  });

  app.notFound((c) => json(c, 404, null, "not found"));
  app.onError((e, c) => {
    console.error(JSON.stringify({ at: new Date().toISOString(), error: e.message.slice(0, 200) }));
    return json(c, 500, null, "internal error");
  });

  return app;
}

/**
 * The host's proxy ends TLS, so the app sees "http://" even though every client used "https://". Requests for our own
 * public host are given the public scheme, so self-links and the x402 payment terms name the URL clients really call.
 * Other hosts (local calls, health probes) are left alone.
 */
export function withPublicOrigin<E>(fetch: (req: Request, env: E) => Response | Promise<Response>, origin?: string) {
  if (!origin) return fetch;
  const pub = new URL(origin);
  return (req: Request, env: E) => {
    const u = new URL(req.url);
    if (u.host !== pub.host || u.protocol === pub.protocol) return fetch(req, env);
    u.protocol = pub.protocol;
    const init: RequestInit & { duplex?: "half" } = { method: req.method, headers: req.headers, signal: req.signal };
    if (req.body) {
      init.body = req.body;
      init.duplex = "half";
    }
    return fetch(new Request(u.toString(), init), env);
  };
}

export function startServer(d: ServerDeps): ServerType {
  const app = buildApp(d);
  return serve({ fetch: withPublicOrigin(app.fetch, d.publicOrigin), port: d.port });
}
