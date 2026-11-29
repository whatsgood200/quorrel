import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { BlockItemStatus } from "@concordium/web-sdk";
import { describe, expect, it } from "vitest";
import { buildApp, type HealthState } from "../src/api/server.js";
import { toTxStatus, type TxStatus } from "../src/sources/txStatus.js";
import { Store } from "../src/state/store.js";

const finalized = (summary: unknown) => ({ status: "finalized", outcome: { blockHash: {}, summary } }) as unknown as BlockItemStatus;

describe("toTxStatus", () => {
  it("passes through pending states", () => {
    expect(toTxStatus({ status: "received" } as unknown as BlockItemStatus)).toEqual({ status: "received" });
    expect(toTxStatus({ status: "committed", outcomes: [] } as unknown as BlockItemStatus)).toEqual({ status: "committed" });
  });
  it("reports a successful contract update", () => {
    expect(toTxStatus(finalized({ type: "accountTransaction", transactionType: "update", events: [] }))).toEqual({
      status: "finalized", outcome: "success", contractUpdate: true,
    });
  });
  it("reports a rejected transaction with its reason", () => {
    const s = toTxStatus(finalized({ type: "accountTransaction", transactionType: "failed", rejectReason: { tag: "RejectedReceive", rejectReason: -7206 } }));
    expect(s).toEqual({ status: "finalized", outcome: "rejected", reason: "RejectedReceive -7206" });
  });
  it("never claims success for an outcome it cannot read", () => {
    expect(toTxStatus(finalized(null))).toMatchObject({ status: "finalized", outcome: "rejected" });
  });
});

describe("GET /v1/concordium/tx/:hash", () => {
  const app = (txStatus?: (h: string) => Promise<TxStatus | null>) =>
    buildApp({
      health: () => ({}) as HealthState,
      store: new Store(join(mkdtempSync(join(tmpdir(), "q-")), "s.json")),
      report: async () => null,
      deepCheck: async () => ({}),
      payment: null,
      clientIp: { mode: "header", name: "x-test-ip" },
      txStatus,
    });
  const get = (a: ReturnType<typeof app>, path: string) => a.request(path, { headers: { "x-test-ip": "5.5.5.5" } });
  const H = "ab".repeat(32);

  it("refuses anything but a 64-hex hash before touching the node", async () => {
    let calls = 0;
    const a = app(async () => (calls++, { status: "received" }));
    for (const bad of ["xyz", "ab".repeat(31), "0x" + H]) expect((await get(a, `/v1/concordium/tx/${bad}`)).status).toBe(400);
    // A traversal never matches the route at all.
    expect((await get(a, `/v1/concordium/tx/../${H}`)).status).toBe(404);
    expect(calls).toBe(0);
  });
  it("answers the status, 404 for an unknown hash, 503 when unavailable", async () => {
    expect(await (await get(app(async () => ({ status: "finalized", outcome: "success", contractUpdate: true })), `/v1/concordium/tx/${H}`)).json()).toEqual({
      data: { status: "finalized", outcome: "success", contractUpdate: true }, error: null,
    });
    expect((await get(app(async () => null), `/v1/concordium/tx/${H}`)).status).toBe(404);
    expect((await get(app(), `/v1/concordium/tx/${H}`)).status).toBe(503);
  });
});
