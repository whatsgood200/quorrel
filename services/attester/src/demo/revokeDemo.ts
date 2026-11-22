import type { Outcome } from "../reconcile.js";

/**
 * "Run the revoke demo": on our own demo agent only, with our own keys, a judge watches a real revocation cross.
 *  1. unlink    the agent's CIS-8 key on Concordium (CIS-8004.setExternalReference to None), finalized
 *  2. withdraw  the attester sees it and revokes the mark on Base (revokeFeedback)
 *  3. refused   QuorrelGate.isAnswerable now reads false on Base
 *  4. relink    the same key is linked again on Concordium, finalized
 *  5. remark    the attester writes a fresh mark on Base, and the gate reads true again
 * Each run costs real gas on two chains, so runs are spaced (one at a time, a cooldown, a daily cap) and refused
 * when the validator's balance is low or issuance is paused (threat-model finding 9).
 */
export type StepName = "unlink" | "withdraw" | "refused" | "relink" | "remark";
export const STEPS: StepName[] = ["unlink", "withdraw", "refused", "relink", "remark"];

export interface Step {
  name: StepName;
  state: "pending" | "running" | "done" | "failed";
  /** Concordium transaction hash (unlink, relink) or Base transaction hash (withdraw, remark). */
  tx?: string;
  note?: string;
}

export interface DemoRun {
  id: number;
  startedAt: string;
  finishedAt: string | null;
  state: "running" | "done" | "failed";
  steps: Step[];
}

export interface DemoDeps {
  tokenId: number;
  erc8004Id: number;
  unlink(): Promise<string>;
  relink(): Promise<string>;
  /** Reconcile the demo token now, under the same per-token lock the loops use. */
  reconcileNow(): Promise<Outcome>;
  /** QuorrelGate.isAnswerable on Base, or null when the gate is not deployed yet. */
  gateAnswerable(): Promise<boolean | null>;
  blocked(): string | null;
  now(): Date;
  cooldownMs: number;
  maxRunsPerDay: number;
  /** Retries for reading the gate after a write, while the RPC catches up. */
  settle?: { tries: number; waitMs: number };
}

export function revokeDemo(d: DemoDeps) {
  let current: DemoRun | null = null;
  let lastStart = 0;
  let day = "";
  let runsToday = 0;
  let nextId = 1;
  const settle = d.settle ?? { tries: 6, waitMs: 5_000 };

  async function gateReads(want: boolean): Promise<string> {
    for (let i = 0; i < settle.tries; i++) {
      const v = await d.gateAnswerable();
      if (v === null) return "QuorrelGate is not deployed yet; the mark state on Base is shown instead";
      if (v === want) return `QuorrelGate.isAnswerable(${d.erc8004Id}) = ${want}`;
      await new Promise((r) => setTimeout(r, settle.waitMs));
    }
    throw new Error(`QuorrelGate still reads ${!want} for agent ${d.erc8004Id}`);
  }

  async function run(r: DemoRun) {
    const step = (n: StepName) => r.steps.find((s) => s.name === n)!;
    const doStep = async (n: StepName, work: () => Promise<{ tx?: string; note?: string }>) => {
      const s = step(n);
      s.state = "running";
      try {
        Object.assign(s, await work(), { state: "done" });
      } catch (e) {
        s.state = "failed";
        s.note = (e as Error).message.slice(0, 200);
        throw e;
      }
    };
    try {
      await doStep("unlink", async () => ({ tx: await d.unlink() }));
      await doStep("withdraw", async () => {
        const o = await d.reconcileNow();
        if (o.action !== "revoked") throw new Error(`attester did not revoke (${o.action}: ${"reasons" in o ? o.reasons.join("; ") : ""})`);
        return { tx: o.txHash, note: o.reasons.join("; ") };
      });
      await doStep("refused", async () => ({ note: await gateReads(false) }));
      await doStep("relink", async () => ({ tx: await d.relink() }));
      await doStep("remark", async () => {
        const o = await d.reconcileNow();
        if (o.action !== "marked") throw new Error(`attester did not mark (${o.action}: ${"reasons" in o ? o.reasons.join("; ") : ""})`);
        return { tx: o.txHash, note: await gateReads(true) };
      });
      r.state = "done";
    } catch {
      r.state = "failed";
    } finally {
      r.finishedAt = d.now().toISOString();
    }
  }

  return {
    status(): { erc8004Id: number; run: DemoRun | null; nextRunAt: string | null; runsLeftToday: number; blocked: string | null } {
      const today = d.now().toISOString().slice(0, 10);
      const left = today === day ? Math.max(0, d.maxRunsPerDay - runsToday) : d.maxRunsPerDay;
      const next = lastStart ? new Date(lastStart + d.cooldownMs) : null;
      return {
        erc8004Id: d.erc8004Id,
        run: current ? structuredClone(current) : null,
        nextRunAt: next && next > d.now() ? next.toISOString() : null,
        runsLeftToday: left,
        blocked: d.blocked(),
      };
    },

    /** Starts a run in the background, or says why not. Never runs two at once. */
    start(): { ok: true; run: DemoRun } | { ok: false; status: 409 | 429 | 503; reason: string } {
      const blocked = d.blocked();
      if (blocked) return { ok: false, status: 503, reason: blocked };
      if (current?.state === "running") return { ok: false, status: 409, reason: "a demo run is in progress; watch it instead" };
      const now = d.now();
      if (lastStart && now.getTime() - lastStart < d.cooldownMs) {
        return { ok: false, status: 429, reason: `the demo runs at most once every ${Math.round(d.cooldownMs / 60_000)} minutes` };
      }
      const today = now.toISOString().slice(0, 10);
      if (today !== day) {
        day = today;
        runsToday = 0;
      }
      if (runsToday >= d.maxRunsPerDay) return { ok: false, status: 429, reason: "today's demo runs are used up; try again tomorrow (UTC)" };
      runsToday++;
      lastStart = now.getTime();
      current = { id: nextId++, startedAt: now.toISOString(), finishedAt: null, state: "running", steps: STEPS.map((name) => ({ name, state: "pending" })) };
      const r = current;
      void run(r);
      return { ok: true, run: structuredClone(r) };
    },
  };
}

export type RevokeDemo = ReturnType<typeof revokeDemo>;
