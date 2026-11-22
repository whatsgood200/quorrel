"use client";

import { useEffect, useState } from "react";
import { z } from "zod";
import { adapterMode } from "@/lib/adapters";
import { explorer, shortHash } from "@/lib/format";
import { Notice } from "./Notice";

const ATTESTER = (process.env.NEXT_PUBLIC_ATTESTER_URL ?? "").replace(/\/$/, "");

const LABELS = {
  unlink: { title: "Owner unlinks the agent key on Concordium", chain: "concordium" },
  withdraw: { title: "Quorrel withdraws the mark on Base", chain: "base" },
  refused: { title: "QuorrelGate now refuses the agent", chain: null },
  relink: { title: "Owner links the key again on Concordium", chain: "concordium" },
  remark: { title: "Quorrel writes a fresh mark on Base", chain: "base" },
} as const;

// Attester data is validated before it reaches an href: Concordium hashes are 64 hex, Base hashes 0x + 64 hex.
const step = z.object({
  name: z.enum(["unlink", "withdraw", "refused", "relink", "remark"]),
  state: z.enum(["pending", "running", "done", "failed"]),
  tx: z.string().regex(/^(0x)?[0-9a-f]{64}$/i).optional(),
  note: z.string().max(200).optional(),
});
const statusSchema = z.object({
  data: z.union([
    z.object({ configured: z.literal(false) }),
    z.object({
      configured: z.literal(true),
      erc8004Id: z.number().int(),
      run: z.object({ id: z.number(), state: z.enum(["running", "done", "failed"]), steps: z.array(step).max(5) }).nullable(),
      nextRunAt: z.string().nullable(),
      runsLeftToday: z.number().int(),
      blocked: z.string().max(200).nullable(),
    }),
  ]),
});
type Status = Extract<z.infer<typeof statusSchema>["data"], { configured: true }>;

async function fetchStatus(): Promise<Status | null> {
  try {
    const p = statusSchema.safeParse(await (await fetch(`${ATTESTER}/v1/demo`, { signal: AbortSignal.timeout(75_000) })).json());
    return p.success && p.data.data.configured ? p.data.data : null;
  } catch {
    return null;
  }
}

/** The judge path: watch a real revocation cross from Concordium to Base on our own demo agent, with our keys. */
export function RevokeDemo({ erc8004Id, onChanged }: { erc8004Id: number; onChanged: () => void }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [starting, setStarting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (adapterMode === "mock" || !ATTESTER) return;
    let live = true;
    void fetchStatus().then((s) => live && s && setStatus(s));
    return () => {
      live = false;
    };
  }, []);

  const running = status?.run?.state === "running";
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => {
      void fetchStatus().then((s) => {
        if (!s) return;
        setStatus(s);
        if (s.run?.state !== "running") onChanged();
      });
    }, 4000);
    return () => clearInterval(t);
  }, [running, onChanged]);

  if (!status || status.erc8004Id !== erc8004Id) return null;

  async function start() {
    setStarting(true);
    setMessage(null);
    try {
      const res = await fetch(`${ATTESTER}/v1/demo/run`, { method: "POST", signal: AbortSignal.timeout(75_000) });
      const body = (await res.json()) as { error?: string | null };
      if (res.status !== 202) setMessage(body.error ?? "The demo could not start.");
      const s = await fetchStatus();
      if (s) setStatus(s);
    } catch {
      setMessage("Could not reach the attester. Try again in a minute.");
    } finally {
      setStarting(false);
    }
  }

  const disabled = starting || running || Boolean(status.blocked) || status.runsLeftToday === 0 || Boolean(status.nextRunAt);
  return (
    <section className="section" aria-label="Revoke demo">
      <h2 className="h2">Watch a revocation cross</h2>
      <p className="muted" style={{ marginTop: 8, maxWidth: "62ch" }}>
        This is our own demo agent. The button unlinks its key on Concordium with our keys, so you can watch the mark come
        off on Base and the gate refuse it, then come back. It costs you nothing and needs no wallet. Each step is a real
        transaction; a full run takes two to four minutes.
      </p>
      <div className="btn-row" style={{ marginTop: 16 }}>
        <button className="btn" onClick={() => void start()} disabled={disabled}>
          {running ? "Running on both chains…" : starting ? "Starting…" : "Run the revoke demo"}
        </button>
      </div>
      <p className="small muted" style={{ marginTop: 8 }} role="status">
        {status.blocked
          ? `Off right now: ${status.blocked}.`
          : status.nextRunAt && !running
            ? `Next run possible after ${new Date(status.nextRunAt).toUTCString().slice(17, 22)} UTC. ${status.runsLeftToday} runs left today.`
            : `${status.runsLeftToday} runs left today (UTC).`}
      </p>
      {message && <Notice kind="error" title="The demo did not start">{message}</Notice>}
      {status.run && (
        <ol className="demo-steps" style={{ marginTop: 16, paddingLeft: 20, display: "grid", gap: 8 }}>
          {status.run.steps.map((s) => {
            const label = LABELS[s.name];
            const href = s.tx && label.chain === "concordium" ? explorer.concordiumTx(s.tx.replace(/^0x/, "")) : s.tx && label.chain === "base" ? explorer.baseTx(s.tx) : null;
            return (
              <li key={s.name}>
                <strong>{label.title}</strong>{" "}
                <span className="small muted">
                  {s.state === "done" ? "done" : s.state === "running" ? "in progress" : s.state === "failed" ? "failed" : "waiting"}
                </span>
                {href && (
                  <>
                    {" · "}
                    <a href={href}><code>{shortHash(s.tx!)}</code></a>
                  </>
                )}
                {s.note && <div className="small muted">{s.note}</div>}
              </li>
            );
          })}
        </ol>
      )}
      {status.run?.state === "done" && (
        <p className="small" style={{ marginTop: 12 }}>
          Done. Try claiming a job with this agent on the <a href={`/bounty?agent=${erc8004Id}`}>bounty board</a>.
        </p>
      )}
    </section>
  );
}
