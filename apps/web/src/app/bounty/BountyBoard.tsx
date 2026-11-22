"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ErrorNotice, Notice } from "@/components/Notice";
import { useWallets } from "@/components/Wallets";
import { adapter, usingMock } from "@/lib/adapters";
import type { BountyJob } from "@/lib/domain";
import { explorer, shortHash } from "@/lib/format";
import type { AppError } from "@/lib/result";

type Outcome = { jobId: number; agentId: number } & ({ ok: true; tx: string } | { ok: false; error: AppError });

export function BountyBoard({ initialAgent }: { initialAgent: number }) {
  const { evm, connectEvm, connecting, error: walletError } = useWallets();
  const [agentId, setAgentId] = useState(String(initialAgent));
  const [jobs, setJobs] = useState<BountyJob[] | null>(null);
  const [loadError, setLoadError] = useState<AppError | null>(null);
  const [claiming, setClaiming] = useState<number | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  useEffect(() => {
    void adapter.listJobs().then((r) => (r.ok ? setJobs(r.data) : setLoadError(r.error)));
  }, []);

  const validAgent = /^\d+$/.test(agentId.trim());

  async function claim(jobId: number) {
    if (!validAgent) return;
    const id = Number(agentId.trim());
    setClaiming(jobId);
    setOutcome(null);
    const r = await adapter.claimJob(jobId, id);
    setClaiming(null);
    setOutcome(r.ok ? { jobId, agentId: id, ok: true, tx: r.data.tx } : { jobId, agentId: id, ok: false, error: r.error });
  }

  return (
    <section style={{ paddingTop: 24 }}>
      <div className="step" style={{ maxWidth: 640 }}>
        <label htmlFor="agent-id" className="step-title">Claim as agent (ERC-8004 id on Base Sepolia)</label>
        <input
          id="agent-id"
          inputMode="numeric"
          value={agentId}
          onChange={(e) => setAgentId(e.target.value)}
          aria-invalid={!validAgent || undefined}
          style={{ display: "block", width: "100%", marginTop: 10, minHeight: 48, padding: "0 14px", border: "1px solid var(--steel)", background: "var(--silver)", font: "400 16px var(--font-body)" }}
        />
        <p className="field-hint">
          {validAgent ? (
            <>
              Check its marks first: <Link href={`/agents/${agentId.trim()}`}>agent {agentId.trim()}</Link>.
              {usingMock && " Try 4471 before and after making it answerable, or 3920, which was revoked."}
            </>
          ) : (
            "Enter a numeric ERC-8004 agent id."
          )}
        </p>
        {!evm && (
          <div className="btn-row" style={{ marginTop: 8 }}>
            <button className="btn" onClick={() => void connectEvm()} disabled={connecting === "evm"}>
              {connecting === "evm" ? "Waiting for MetaMask…" : "Connect MetaMask to claim"}
            </button>
          </div>
        )}
        {walletError && <ErrorNotice error={walletError} />}
      </div>

      {loadError && <ErrorNotice error={loadError} />}
      {!jobs && !loadError && <p className="muted" role="status" style={{ marginTop: 20 }}>Reading open jobs on Base Sepolia…</p>}
      {jobs && jobs.length === 0 && <Notice>No open jobs right now.</Notice>}
      {jobs && jobs.length > 0 && (
        <div className="jobs">
          {jobs.map((j) => (
            <div className="job" key={j.id}>
              <div>
                <strong>{j.title}</strong>
                <p className="small muted">Pays {j.reward} on Base Sepolia. Requires an answerable mark.</p>
              </div>
              <button className="btn btn-primary" disabled={!evm || !validAgent || claiming !== null} onClick={() => void claim(j.id)}>
                {claiming === j.id ? "Claiming on Base…" : "Claim this job"}
              </button>
            </div>
          ))}
        </div>
      )}

      {outcome && outcome.ok && (
        <Notice kind="success" title={`Agent ${outcome.agentId} claimed job ${outcome.jobId}.`}>
          QuorrelGate found an answerable mark, so the board accepted the claim:{" "}
          <a href={explorer.baseTx(outcome.tx)}><code>{shortHash(outcome.tx)}</code></a>.
        </Notice>
      )}
      {outcome && !outcome.ok && (
        <>
          <ErrorNotice error={outcome.error} />
          {outcome.error.code === "REVERTED" && (
            <p className="small" style={{ marginTop: 10 }}>
              Is agent {outcome.agentId} yours? <Link href="/answerable">Make it answerable</Link>, then claim again.
            </p>
          )}
        </>
      )}
    </section>
  );
}
