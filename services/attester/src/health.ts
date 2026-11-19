import { createServer, type Server } from "node:http";

export interface HealthState {
  startedAt: string;
  network: { concordium: string; base: number };
  lastConcordiumBlock: number | null;
  lastBaseTx: string | null;
}

// Minimal health endpoint so the live demo can be debugged in seconds.
export function startHealthServer(port: number, state: () => HealthState): Server {
  const server = createServer((req, res) => {
    if (req.method === "GET" && req.url === "/healthz") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ data: { status: "ok", ...state() }, error: null }));
      return;
    }
    res.writeHead(404, { "content-type": "application/json" });
    res.end(JSON.stringify({ data: null, error: "not found" }));
  });
  server.listen(port);
  return server;
}
