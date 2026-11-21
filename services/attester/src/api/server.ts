import { serve, type ServerType } from "@hono/node-server";
import { getConnInfo } from "@hono/node-server/conninfo";
import { Hono, type Context, type MiddlewareHandler } from "hono";
import { canonicalize } from "../core/evidence.js";
import type { Store } from "../state/store.js";
import type { AgentReport } from "./report.js";

export interface HealthState {
  startedAt: string;
  mode: "live" | "dry-run";
  validator: string;
  issuancePaused: boolean;
  balanceLow: boolean;
  paymentsConfigured: boolean;
  lastPollAt: string | null;
  lastSweepAt: string | null;
  lastError: string | null;
}

export interface ServerDeps {
  port: number;
  health: () => HealthState;
  store: Store;
  report: (erc8004Id: number) => Promise<AgentReport | null>;
  deepCheck: (erc8004Id: number) => Promise<unknown>;
  /** x402 middleware for the deep-check route, or null when no payment account is configured. */
  payment: MiddlewareHandler | null;
  /** Header set by the hosting proxy with the real client IP (e.g. "fly-client-ip"); unset means use the socket. */
  clientIpHeader?: string;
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
  const ipOf = (c: Context) => {
    const fromProxy = d.clientIpHeader ? c.req.header(d.clientIpHeader) : undefined;
    if (fromProxy) return fromProxy;
    try {
      return getConnInfo(c).remote.address ?? "unknown";
    } catch {
      return "unknown"; // no socket (in-process requests in tests)
    }
  };

  app.use("*", async (c, next) => {
    await next();
    c.header("x-content-type-options", "nosniff");
    c.header("access-control-allow-origin", "*");
    c.header("access-control-expose-headers", "PAYMENT-REQUIRED, PAYMENT-RESPONSE");
  });
  app.use("*", rateLimit("all", 10, 10_000, ipOf));
  app.use("/v1/deep-check/*", rateLimit("deep", 5, 60_000, ipOf));

  app.get("/healthz", (c) => json(c, 200, { status: "ok", ...d.health() }));

  app.get("/marks", (c) =>
    json(
      c,
      200,
      Object.values(d.store.state.marks).map(({ tokenId, erc8004AgentId, boundKey, txHash, markedAt, evidenceHash }) => ({
        tokenId, erc8004AgentId, boundKey, txHash, markedAt, evidenceHash,
        badge: d.store.state.evidence[evidenceHash]?.concordium.badge ?? null,
      })),
    ),
  );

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

  // Free check: live mark state on Base plus our published evidence. Short CDN cache absorbs floods.
  const cache = new Map<number, { at: number; body: AgentReport | null }>();
  app.get("/v1/agents/:id", async (c) => {
    const id = agentId(c);
    if (id === null) return json(c, 400, null, "agent id must be a non-negative integer");
    const hit = cache.get(id);
    let report = hit && Date.now() - hit.at < 30_000 ? hit.body : undefined;
    if (report === undefined) {
      try {
        report = await d.report(id);
      } catch (e) {
        return json(c, 502, null, `could not read Base Sepolia: ${(e as Error).message.slice(0, 120)}`);
      }
      if (cache.size > 5000) cache.clear();
      cache.set(id, { at: Date.now(), body: report });
    }
    if (!report) return json(c, 404, null, `no ERC-8004 agent ${id} on Base Sepolia`);
    return json(c, 200, report, null, "public, max-age=15, s-maxage=30");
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

export function startServer(d: ServerDeps): ServerType {
  return serve({ fetch: buildApp(d).fetch, port: d.port });
}
