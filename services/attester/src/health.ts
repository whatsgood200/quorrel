import { createServer, type Server } from "node:http";
import { canonicalize } from "./core/evidence.js";
import type { Store } from "./state/store.js";

export interface HealthState {
  startedAt: string;
  mode: "live" | "dry-run";
  validator: string;
  issuancePaused: boolean;
  balanceLow: boolean;
  lastPollAt: string | null;
  lastSweepAt: string | null;
  lastError: string | null;
}

const WINDOW_MS = 10_000;
const MAX_PER_WINDOW = 10;

/**
 * Read-only public endpoints: /healthz, /marks and /evidence/<hash>.json.
 * Nothing here can trigger a write. Per-IP rate limit of 10 requests per 10 s (429 above that).
 */
export function startServer(port: number, health: () => HealthState, store: Store): Server {
  const hits = new Map<string, { start: number; n: number }>();
  const send = (res: import("node:http").ServerResponse, status: number, body: string, immutable = false) => {
    res.writeHead(status, {
      "content-type": "application/json",
      // Evidence is content-addressed by its hash, so it never changes and can be cached forever.
      "cache-control": immutable ? "public, max-age=31536000, immutable" : "no-store",
      "access-control-allow-origin": "*",
      "x-content-type-options": "nosniff",
    });
    res.end(body);
  };

  const server = createServer((req, res) => {
    const ip = req.socket.remoteAddress ?? "?";
    const now = Date.now();
    const h = hits.get(ip);
    if (!h || now - h.start > WINDOW_MS) hits.set(ip, { start: now, n: 1 });
    else if (++h.n > MAX_PER_WINDOW) return send(res, 429, JSON.stringify({ data: null, error: "rate limited" }));
    if (hits.size > 10_000) hits.clear(); // bound memory under a flood of addresses

    if (req.method !== "GET") return send(res, 405, JSON.stringify({ data: null, error: "method not allowed" }));
    const path = (req.url ?? "/").split("?")[0];

    if (path === "/healthz") return send(res, 200, JSON.stringify({ data: { status: "ok", ...health() }, error: null }));
    if (path === "/marks") {
      const marks = Object.values(store.state.marks).map(({ tokenId, erc8004AgentId, boundKey, txHash, markedAt, evidenceHash }) => ({
        tokenId, erc8004AgentId, boundKey, txHash, markedAt, evidenceHash,
      }));
      return send(res, 200, JSON.stringify({ data: marks, error: null }));
    }
    const m = /^\/evidence\/(0x[0-9a-f]{64})\.json$/.exec(path);
    if (m) {
      const e = store.state.evidence[m[1]];
      // Canonical form: its SHA-256 is exactly the feedbackHash written on Base.
      return e ? send(res, 200, canonicalize(e), true) : send(res, 404, JSON.stringify({ data: null, error: "no such evidence" }));
    }
    return send(res, 404, JSON.stringify({ data: null, error: "not found" }));
  });
  server.listen(port);
  return server;
}
