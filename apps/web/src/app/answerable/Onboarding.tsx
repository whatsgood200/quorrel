"use client";

import Link from "next/link";
import { useEffect, useReducer, useState } from "react";
import { CrossingRail } from "@/components/CrossingRail";
import { ErrorNotice, Notice } from "@/components/Notice";
import { useWallets } from "@/components/Wallets";
import { adapter } from "@/lib/adapters";
import type { EvmAgent } from "@/lib/domain";
import { explorer, shortHash } from "@/lib/format";
import { initialOnboarding, isPast, onboardingReducer, type Phase } from "@/lib/onboarding";

export function Onboarding() {
  const wallets = useWallets();
  const [s, dispatch] = useReducer(onboardingReducer, initialOnboarding);
  const [consent, setConsent] = useState(false);

  // Both wallets connected moves the flow on to picking an agent.
  useEffect(() => {
    if (s.phase === "connect" && wallets.evm && wallets.ccd) dispatch({ type: "WALLETS_READY" });
  }, [s.phase, wallets.evm, wallets.ccd]);

  async function pick(agent: EvmAgent) {
    if (!wallets.ccd) return;
    dispatch({ type: "START" });
    const r = await adapter.canonicalBytes(wallets.ccd.address, agent);
    if (!r.ok) return dispatch({ type: "FAIL", error: r.error });
    dispatch({ type: "PICK", agent, bytes: r.data });
  }

  async function sign() {
    if (!s.bytes) return;
    dispatch({ type: "START" });
    const r = await adapter.signWithAgentKey(s.bytes.hex);
    if (!r.ok) return dispatch({ type: "FAIL", error: r.error });
    dispatch({ type: "SIGNED", signature: r.data.signature });
  }

  async function bind() {
    if (!s.signature) return;
    dispatch({ type: "START" });
    const r = await adapter.bindKey(s.signature);
    if (!r.ok) return dispatch({ type: "FAIL", error: r.error });
    dispatch({ type: "BOUND", tx: r.data.tx });
  }

  async function register() {
    if (!s.agent) return;
    dispatch({ type: "START" });
    const r = await adapter.registerOnConcordium(s.agent);
    if (!r.ok) return dispatch({ type: "FAIL", error: r.error });
    dispatch({ type: "REGISTERED", tx: r.data.tx, badge: r.data.badge });
    const issued = await adapter.trackIssue(r.data.badge, (p) => dispatch({ type: "PROGRESS", step: p.step }));
    if (!issued.ok) return dispatch({ type: "FAIL", error: issued.error });
    dispatch({ type: "ISSUED", baseTx: issued.data.baseTx });
  }

  const stepState = (step: Phase) => (isPast(s.phase, step) ? "done" : s.phase === step ? "current" : "locked");

  return (
    <>
      <ol className="steps">
        <Step n={1} title="Connect both wallets" state={stepState("connect")}>
          <p className="muted">
            MetaMask holds your agent&apos;s key on Base Sepolia. The Concordium Wallet for Web holds your verified identity on
            testnet.
          </p>
          <div className="btn-row">
            <button className="btn" onClick={() => void wallets.connectEvm()} disabled={!!wallets.evm || wallets.connecting === "evm"}>
              {wallets.evm ? `MetaMask: ${shortHash(wallets.evm.address)}` : wallets.connecting === "evm" ? "Waiting for MetaMask…" : "Connect MetaMask"}
            </button>
            <button className="btn" onClick={() => void wallets.connectCcd()} disabled={!!wallets.ccd || wallets.connecting === "ccd"}>
              {wallets.ccd ? `Concordium: ${shortHash(wallets.ccd.address, 6, 4)}` : wallets.connecting === "ccd" ? "Waiting for the Concordium wallet…" : "Connect Concordium wallet"}
            </button>
          </div>
          {wallets.error && <ErrorNotice error={wallets.error} />}
          <p className="small muted">
            No Concordium identity yet? Create one in the Concordium Wallet for Web with a testnet identity provider; it takes a
            few minutes.
          </p>
        </Step>

        <Step n={2} title="Choose the agent" state={stepState("pick")}>
          {s.phase === "pick" && wallets.evm && <AgentPicker owner={wallets.evm.address} onPick={pick} busy={s.busy} />}
          {s.agent && isPast(s.phase, "pick") && (
            <p>
              {s.agent.name}, ERC-8004 id {s.agent.erc8004Id} on Base Sepolia.
            </p>
          )}
        </Step>

        <Step n={3} title="Sign with the agent key" state={stepState("sign")}>
          {s.phase === "sign" && s.bytes && (
            <>
              <p className="muted">
                MetaMask signs these {s.bytes.byteLength} bytes. They name your Concordium account and this network, so the
                signature cannot be reused for another account or chain. Signing costs nothing.
              </p>
              <div className="bytes" aria-label="Bytes to sign">{s.bytes.hex}</div>
              <div className="btn-row">
                <button className="btn btn-primary" onClick={() => void sign()} disabled={s.busy}>
                  {s.busy ? "Waiting for MetaMask…" : "Sign with the agent key"}
                </button>
              </div>
            </>
          )}
          {s.signature && <p className="small muted">Signed: <code>{shortHash(s.signature, 10, 6)}</code></p>}
        </Step>

        <Step n={4} title="Bind the key on Concordium" state={stepState("bind")}>
          {s.phase === "bind" && (
            <>
              <p className="muted">
                The key registry checks the signature on chain and records that this Ethereum key belongs to your verified
                account. You pay a testnet fee in test CCD; nothing else.
              </p>
              <PublicLinkConsent checked={consent} onChange={setConsent} />
              <div className="btn-row">
                <button className="btn btn-primary" onClick={() => void bind()} disabled={s.busy || !consent}>
                  {s.busy ? "Binding on Concordium…" : "Bind this key"}
                </button>
              </div>
            </>
          )}
          {s.bindTx && (
            <p className="small">
              Bound in <a href={explorer.concordiumTx(s.bindTx)}><code>{shortHash(s.bindTx)}</code></a>.
            </p>
          )}
        </Step>

        <Step n={5} title="Register and strike the marks" state={stepState("register")}>
          {s.phase === "register" && (
            <>
              <p className="muted">
                Registers the agent in Concordium&apos;s agent registry, linked to the bound key, and publishes its card with the
                Verified by Concordium badge. Quorrel then writes the marks on Base.
              </p>
              <div className="btn-row">
                <button className="btn btn-primary" onClick={() => void register()} disabled={s.busy}>
                  {s.busy ? "Registering on Concordium…" : "Register on Concordium"}
                </button>
              </div>
            </>
          )}
          {(s.phase === "issue" || s.phase === "done") && <CrossingRail reached={s.reached} />}
        </Step>
      </ol>

      {s.error && s.phase !== "connect" && <ErrorNotice error={s.error} />}

      {s.phase === "done" && s.agent && s.baseTx && (
        <Notice kind="success" title={`${s.agent.name} is answerable.`}>
          The marks are on the agent&apos;s ERC-8004 record:{" "}
          <a href={explorer.baseTx(s.baseTx)}><code>{shortHash(s.baseTx)}</code></a>.
          <div className="btn-row" style={{ marginTop: 12 }}>
            <Link className="btn btn-primary" href={`/agents/${s.agent.erc8004Id}`}>
              See {s.agent.name}&apos;s marks
            </Link>
            <Link className="btn" href={`/bounty?agent=${s.agent.erc8004Id}`}>
              Try it on the bounty board
            </Link>
          </div>
        </Notice>
      )}
    </>
  );
}

/**
 * Threat-model finding 24, accepted by Right on this condition: the operator confirms, before binding, that the link
 * is public and permanent. The list says exactly what goes on Base, and that no personal attributes do.
 */
function PublicLinkConsent({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="notice" style={{ marginTop: 0 }}>
      <strong>What becomes public, permanently</strong>
      Quorrel writes these facts on Base inside the mark. They cannot be deleted later, even if you revoke the mark:
      <ul style={{ margin: "8px 0 8px 18px", padding: 0 }}>
        <li>that your Concordium account backs this Ethereum agent key</li>
        <li>the identity provider that verified you, and the privacy guardians who hold your disclosure keys</li>
        <li>when your identity credential expires, and how many agents your account runs</li>
      </ul>
      Your name, date of birth, nationality and documents are never published.
      <label style={{ display: "flex", gap: 10, alignItems: "flex-start", marginTop: 10, cursor: "pointer" }}>
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} style={{ width: 18, height: 18, marginTop: 3 }} />
        <span>I understand this link is public and permanent.</span>
      </label>
    </div>
  );
}

function Step({ n, title, state, children }: { n: number; title: string; state: "done" | "current" | "locked"; children: React.ReactNode }) {
  return (
    <li className={state === "locked" ? "step step-locked" : "step"} aria-current={state === "current" ? "step" : undefined}>
      <div className="step-head">
        <span className="step-num">{n}</span>
        <span className="step-title">{title}</span>
        <span className={state === "done" ? "step-state done" : "step-state"}>
          {state === "done" ? "Done" : state === "current" ? "Now" : "Later"}
        </span>
      </div>
      {state !== "locked" && <div className="step-body">{children}</div>}
    </li>
  );
}

function AgentPicker({ owner, onPick, busy }: { owner: string; onPick: (a: EvmAgent) => void; busy: boolean }) {
  const [agents, setAgents] = useState<EvmAgent[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<number | null>(null);

  useEffect(() => {
    let live = true;
    void adapter.listOwnedAgents(owner).then((r) => {
      if (!live) return;
      if (r.ok) setAgents(r.data);
      else setError(r.error.message);
    });
    return () => {
      live = false;
    };
  }, [owner]);

  if (error) return <Notice kind="error" title="Could not read your agents">{error}</Notice>;
  if (!agents) return <p className="muted" role="status">Reading ERC-8004 agents owned by {shortHash(owner)} on Base Sepolia…</p>;
  if (agents.length === 0) {
    return (
      <Notice title="No ERC-8004 agents found for this wallet">
        {shortHash(owner)} owns no agents in the ERC-8004 identity registry on Base Sepolia. Register your agent there first,
        or connect the wallet that owns it.
      </Notice>
    );
  }
  const picked = agents.find((a) => a.erc8004Id === chosen);
  return (
    <>
      <fieldset className="agent-pick" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="muted" style={{ marginBottom: 8 }}>Agents owned by {shortHash(owner)}</legend>
        {agents.map((a) => (
          <label key={a.erc8004Id}>
            <input type="radio" name="agent" checked={chosen === a.erc8004Id} onChange={() => setChosen(a.erc8004Id)} />
            <span>
              <strong>{a.name}</strong>, id {a.erc8004Id}. {a.description && <span className="muted">{/[.!?…]$/.test(a.description) ? a.description : `${a.description}.`}</span>}
            </span>
          </label>
        ))}
      </fieldset>
      <div className="btn-row">
        <button className="btn btn-primary" disabled={!picked || busy} onClick={() => picked && onPick(picked)}>
          {picked ? `Continue with ${picked.name}` : "Choose an agent to continue"}
        </button>
      </div>
    </>
  );
}
