"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CheckForm } from "@/components/CheckForm";
import { ErrorNotice, Notice } from "@/components/Notice";
import { Plate } from "@/components/Plate";
import { RevokeDemo } from "@/components/RevokeDemo";
import { useWallets } from "@/components/Wallets";
import { adapter } from "@/lib/adapters";
import type { AgentReport } from "@/lib/domain";
import { dateUtc, explorer, shortHash } from "@/lib/format";
import type { AppError } from "@/lib/result";

type View =
  | { state: "loading" }
  | { state: "error"; error: AppError }
  | { state: "ready"; report: AgentReport };

export function AgentView({ query }: { query: string }) {
  const [view, setView] = useState<View>({ state: "loading" });
  const [nonce, setNonce] = useState(0);

  // The page is keyed by query, so a new query mounts a fresh view already in the loading state.
  useEffect(() => {
    let live = true;
    void adapter.getReport(query).then((r) => {
      if (live) setView(r.ok ? { state: "ready", report: r.data } : { state: "error", error: r.error });
    });
    return () => {
      live = false;
    };
  }, [query, nonce]);

  const reload = () => {
    setView({ state: "loading" });
    setNonce((n) => n + 1);
  };

  return (
    <div className="wrap">
      <section style={{ paddingTop: 40 }}>
        <p className="small muted">
          <Link href="/">Check another agent</Link>
        </p>
        {view.state === "loading" && <Loading query={query} />}
        {view.state === "error" && (
          <>
            <ErrorNotice error={view.error} />
            {view.error.code === "NETWORK" ? (
              <div className="btn-row" style={{ marginTop: 16 }}>
                <button className="btn" onClick={reload}>
                  Try again
                </button>
              </div>
            ) : (
              <CheckForm initial={query} />
            )}
          </>
        )}
        {view.state === "ready" && (
          <>
            {view.report.sample && <p className="small muted" style={{ marginTop: 16 }}>Sample data.</p>}
            <Plate report={view.report} />
            <Evidence report={view.report} />
            <RevokeDemo erc8004Id={view.report.agent.erc8004Id} onChanged={reload} />
            <OwnerActions report={view.report} onChanged={reload} />
          </>
        )}
      </section>
    </div>
  );
}

/** After a few seconds, explains that a free-hosted attester may be waking up, so a slow check does not look broken. */
function Loading({ query }: { query: string }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 6000);
    return () => clearTimeout(t);
  }, []);
  return (
    <>
      <p className="muted" style={{ marginTop: 24 }} role="status">
        {slow
          ? "Still working. The attester runs on a free host that sleeps when idle; waking it can take up to a minute."
          : `Reading ERC-8004 on Base Sepolia and the Concordium registry for ${query}…`}
      </p>
      <div className="skeleton" aria-hidden="true" />
    </>
  );
}

function Evidence({ report }: { report: AgentReport }) {
  if (!report.concordium || !report.base) return null;
  return (
    <section className="section" aria-label="Evidence">
      <h2 className="h2">The evidence</h2>
      <p className="muted" style={{ marginTop: 8, maxWidth: "62ch" }}>
        Anyone can re-check these facts on Concordium. The hash of this file is written into the mark on Base, so it cannot
        change after the fact.
      </p>
      <dl className="kv">
        <dt>Concordium badge</dt>
        <dd><code>{report.concordium.badge}</code></dd>
        <dt>Owner account</dt>
        <dd><code>{shortHash(report.concordium.ownerAccount, 8, 6)}</code></dd>
        {report.concordium.bindTx && (
          <>
            <dt>Agent key bound</dt>
            <dd><a href={explorer.concordiumTx(report.concordium.bindTx)}><code>{shortHash(report.concordium.bindTx)}</code></a></dd>
          </>
        )}
        <dt>Mark written on Base</dt>
        <dd><a href={explorer.baseTx(report.base.feedbackTx)}><code>{shortHash(report.base.feedbackTx)}</code></a>, {dateUtc(report.base.writtenAt)}</dd>
        <dt>Evidence file hash</dt>
        <dd><code>{report.evidence ? shortHash(report.evidence.sha256, 10, 8) : "not published"}</code></dd>
        <dt>Agent owner on Base</dt>
        <dd><a href={explorer.baseAddress(report.agent.owner)}><code>{shortHash(report.agent.owner)}</code></a></dd>
      </dl>
    </section>
  );
}

/** Revoke is only offered to the Concordium account that owns the mark. */
function OwnerActions({ report, onChanged }: { report: AgentReport; onChanged: () => void }) {
  const { ccd, connectCcd, connecting, error: walletError } = useWallets();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AppError | null>(null);
  const [confirming, setConfirming] = useState(false);
  if (report.status !== "answerable" || !report.concordium) return null;

  const isOwner = ccd?.address === report.concordium.ownerAccount;

  async function revoke() {
    if (!report.concordium) return;
    setBusy(true);
    setError(null);
    const r = await adapter.revoke(report.concordium.badge);
    setBusy(false);
    setConfirming(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    onChanged();
  }

  return (
    <section className="section" aria-label="Owner actions">
      <h2 className="h2">Is this your agent?</h2>
      {!ccd && (
        <>
          <p className="muted" style={{ marginTop: 8 }}>Connect the Concordium account that owns the mark to manage it.</p>
          <div className="btn-row" style={{ marginTop: 16 }}>
            <button className="btn" onClick={() => void connectCcd()} disabled={connecting === "ccd"}>
              {connecting === "ccd" ? "Waiting for the Concordium wallet…" : "Connect Concordium wallet"}
            </button>
          </div>
          {walletError && <ErrorNotice error={walletError} />}
        </>
      )}
      {ccd && !isOwner && (
        <Notice title="Connected account does not own this mark">
          {shortHash(ccd.address, 8, 6)} is connected. Only the owner account can revoke this agent&apos;s marks.
        </Notice>
      )}
      {ccd && isOwner && (
        <>
          <p className="muted" style={{ marginTop: 8, maxWidth: "62ch" }}>
            Revoking withdraws the marks on Base in the same flow. Contracts that use QuorrelGate refuse the agent from the next
            block. You can make it answerable again later with a new binding.
          </p>
          {!confirming ? (
            <div className="btn-row" style={{ marginTop: 16 }}>
              <button className="btn btn-danger" onClick={() => setConfirming(true)}>
                Revoke the marks
              </button>
            </div>
          ) : (
            <Notice kind="pending" title="Revoke the marks on this agent?">
              You pay a Concordium testnet fee (test tokens). Nothing comes back. Counterparties stop accepting this agent.
              <div className="btn-row" style={{ marginTop: 12 }}>
                <button className="btn btn-danger" onClick={() => void revoke()} disabled={busy}>
                  {busy ? "Revoking on Concordium…" : "Yes, revoke the marks"}
                </button>
                <button className="btn btn-quiet" onClick={() => setConfirming(false)} disabled={busy}>
                  Keep the marks
                </button>
              </div>
            </Notice>
          )}
          {error && <ErrorNotice error={error} />}
        </>
      )}
    </section>
  );
}
