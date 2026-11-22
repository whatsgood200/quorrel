import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildApp, type HealthState } from "../src/api/server.js";
import { serializeSetExternalReference, tokenIdHex } from "../src/demo/externalRef.js";
import { revokeDemo, type DemoDeps } from "../src/demo/revokeDemo.js";
import { keyedLock } from "../src/lock.js";
import type { Outcome } from "../src/reconcile.js";
import { Store } from "../src/state/store.js";
import fx from "./fixtures/setExternalReference.json";

const schema = Uint8Array.from(Buffer.from(fx.cis8004SchemaBase64, "base64")).buffer;
const key = { namespace: fx.key.namespace, keyType: fx.key.key_type, publicKeyHex: fx.key.public_key_hex };
const hex = (p: { buffer: Uint8Array }) => Buffer.from(p.buffer).toString("hex");

describe("setExternalReference parameters", () => {
  it("match the registry builder byte for byte, for unlink and for relink", () => {
    expect(hex(serializeSetExternalReference(schema, fx.tokenId, null))).toBe(fx.unlinkHex);
    expect(hex(serializeSetExternalReference(schema, fx.tokenId, key))).toBe(fx.linkHex);
  });

  it("refuses a key that is not a 65-byte uncompressed key", () => {
    expect(() => serializeSetExternalReference(schema, 1, { ...key, publicKeyHex: "02" + "11".repeat(32) })).toThrow();
  });

  it("encodes u64 token ids little-endian", () => {
    expect(tokenIdHex(300)).toBe("2c01000000000000");
  });
});

describe("keyed lock", () => {
  it("never runs two tasks for one key at once, but lets other keys run", async () => {
    const withLock = keyedLock();
    let running = 0;
    let peak = 0;
    const task = async () => {
      peak = Math.max(peak, ++running);
      await new Promise((r) => setTimeout(r, 5));
      running--;
    };
    await Promise.all([withLock(1, task), withLock(1, task), withLock(1, task)]);
    expect(peak).toBe(1);
    const order: string[] = [];
    await Promise.all([withLock(2, async () => { await new Promise((r) => setTimeout(r, 10)); order.push("a"); }), withLock(3, async () => order.push("b"))]);
    expect(order).toEqual(["b", "a"]);
  });

  it("keeps working after a task throws", async () => {
    const withLock = keyedLock();
    await expect(withLock(1, async () => { throw new Error("x"); })).rejects.toThrow("x");
    expect(await withLock(1, async () => 7)).toBe(7);
  });
});

function harness(over: Partial<DemoDeps> = {}) {
  let clock = new Date("2026-11-22T10:00:00Z");
  let answerable = true;
  const calls: string[] = [];
  const deps: DemoDeps = {
    tokenId: 300,
    erc8004Id: 13,
    unlink: async () => { calls.push("unlink"); return "c1"; },
    relink: async () => { calls.push("relink"); return "c2"; },
    reconcileNow: async (): Promise<Outcome> => {
      calls.push("reconcile");
      answerable = !answerable;
      return answerable
        ? { tokenId: 300, action: "marked", erc8004AgentId: 13, txHash: "0xmark" }
        : { tokenId: 300, action: "revoked", erc8004AgentId: 13, txHash: "0xrevoke", reasons: ["no CIS-8 key linked"] };
    },
    gateAnswerable: async () => answerable,
    blocked: () => null,
    now: () => clock,
    cooldownMs: 5 * 60_000,
    maxRunsPerDay: 2,
    settle: { tries: 2, waitMs: 1 },
    ...over,
  };
  const demo = revokeDemo(deps);
  const finish = async () => {
    for (let i = 0; i < 100 && demo.status().run?.state === "running"; i++) await new Promise((r) => setTimeout(r, 2));
    return demo.status().run!;
  };
  return { demo, calls, finish, advance: (ms: number) => (clock = new Date(clock.getTime() + ms)) };
}

describe("revoke demo", () => {
  it("runs unlink, withdraw, refused, relink, remark in order with real hashes", async () => {
    const { demo, calls, finish } = harness();
    expect(demo.start().ok).toBe(true);
    const run = await finish();
    expect(run.state).toBe("done");
    expect(calls).toEqual(["unlink", "reconcile", "relink", "reconcile"]);
    expect(run.steps.map((s) => [s.name, s.state, s.tx ?? null])).toEqual([
      ["unlink", "done", "c1"], ["withdraw", "done", "0xrevoke"], ["refused", "done", null], ["relink", "done", "c2"], ["remark", "done", "0xmark"],
    ]);
    expect(run.steps[2].note).toBe("QuorrelGate.isAnswerable(13) = false");
  });

  it("stops at the first failure and never relinks after a failed unlink", async () => {
    const { demo, calls, finish } = harness({ unlink: async () => { throw new Error("rejected by Concordium"); } });
    demo.start();
    const run = await finish();
    expect(run.state).toBe("failed");
    expect(run.steps[0]).toMatchObject({ state: "failed", note: "rejected by Concordium" });
    expect(run.steps.slice(1).every((s) => s.state === "pending")).toBe(true);
    expect(calls).toEqual([]);
  });

  it("fails the run when the attester does not revoke", async () => {
    const { demo, finish } = harness({ reconcileNow: async () => ({ tokenId: 300, action: "unchanged", reasons: ["already marked"] }) });
    demo.start();
    const run = await finish();
    expect(run.steps[1]).toMatchObject({ state: "failed" });
    expect(run.steps[1].note).toContain("did not revoke");
  });

  it("fails when the gate still reads answerable after the withdrawal", async () => {
    const { demo, finish } = harness({ gateAnswerable: async () => true });
    demo.start();
    expect((await finish()).steps[2]).toMatchObject({ state: "failed" });
  });

  it("refuses a second start while running, inside the cooldown, and past the daily cap", async () => {
    const { demo, finish, advance } = harness();
    expect(demo.start().ok).toBe(true);
    expect(demo.start()).toMatchObject({ ok: false, status: 409 });
    await finish();
    expect(demo.start()).toMatchObject({ ok: false, status: 429 });
    advance(5 * 60_000 + 1);
    expect(demo.start().ok).toBe(true);
    await finish();
    advance(5 * 60_000 + 1);
    expect(demo.start()).toMatchObject({ ok: false, status: 429, reason: expect.stringContaining("used up") });
    expect(demo.status().runsLeftToday).toBe(0);
    advance(24 * 60 * 60_000);
    expect(demo.start().ok).toBe(true);
  });

  it("refuses to start while blocked (dry-run, paused or low balance) and does not use up a run", async () => {
    let blocked: string | null = "the validator's Base Sepolia balance is low";
    const { demo, calls } = harness({ blocked: () => blocked });
    expect(demo.start()).toMatchObject({ ok: false, status: 503 });
    expect(calls).toEqual([]);
    blocked = null;
    expect(demo.status().runsLeftToday).toBe(2);
  });
});

describe("demo API", () => {
  const health = {} as HealthState;
  const appWith = (demo?: ReturnType<typeof revokeDemo>) =>
    buildApp({
      health: () => health,
      store: new Store(join(mkdtempSync(join(tmpdir(), "q-")), "s.json")),
      report: async () => null,
      deepCheck: async () => ({}),
      payment: null,
      clientIp: { mode: "header", name: "x-test-ip" },
      demo,
    });
  const post = (a: ReturnType<typeof appWith>, ip: string) => a.request("/v1/demo/run", { method: "POST", headers: { "x-test-ip": ip } });

  it("says when the demo is not configured", async () => {
    const a = appWith();
    expect(await (await a.request("/v1/demo", { headers: { "x-test-ip": "1.1.1.1" } })).json()).toEqual({ data: { configured: false }, error: null });
    expect((await post(a, "1.1.1.2")).status).toBe(503);
  });

  it("starts with 202, then limits each IP to one start per 5 minutes; GET cannot start a run", async () => {
    const { demo } = harness({ cooldownMs: 60_000 });
    const a = appWith(demo);
    expect((await a.request("/v1/demo/run", { headers: { "x-test-ip": "2.2.2.1" } })).status).toBe(404);
    expect((await post(a, "2.2.2.2")).status).toBe(202);
    expect((await post(a, "2.2.2.2")).status).toBe(429);
    const status = (await (await a.request("/v1/demo", { headers: { "x-test-ip": "2.2.2.3" } })).json()) as { data: { configured: boolean; run: unknown } };
    expect(status.data.configured).toBe(true);
    expect(status.data.run).toBeTruthy();
  });
});
