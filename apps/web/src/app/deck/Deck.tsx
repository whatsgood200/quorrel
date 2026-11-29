"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Punch } from "@/components/Punch";
import "./deck.css";

const BS = "https://base-sepolia.blockscout.com";
const CCDX = "https://ccdexplorer.io/testnet";

function Slide({ children, kicker }: { children: React.ReactNode; kicker?: string }) {
  return (
    <section className="deck-slide">
      {kicker && <p className="deck-kicker">{kicker}</p>}
      {children}
    </section>
  );
}

const SLIDES: React.ReactNode[] = [
  <Slide key="title">
    <h1 className="deck-title">Quorrel</h1>
    <p className="deck-lead">Ethereum agents that answer to a verified person.</p>
    <p className="deck-quote">Self and World prove a unique human. Quorrel proves an answerable one.</p>
    <p className="deck-small">Concordium Trusted Agents Hackathon · Concordium testnet and Base Sepolia · quorrel.vercel.app</p>
  </Slide>,

  <Slide key="problem" kicker="The problem">
    <h2 className="deck-h2">Ethereum cannot see who stands behind an agent.</h2>
    <div className="deck-stats">
      <div>
        <strong>48%</strong>
        <span>of the 5,176 agents in Concordium&apos;s mainnet Agent Registry already link a key on another chain (596 Ethereum keys).</span>
      </div>
      <div>
        <strong>0</strong>
        <span>of the first 10,000 ERC-8004 reviews on Base Sepolia mention Concordium. Ethereum cannot read the link.</span>
      </div>
      <div>
        <strong>81%</strong>
        <span>of valid ERC-8004 service agents carry Sybil-flagged feedback (arXiv 2606.26028). Anyone can review anyone.</span>
      </div>
    </div>
    <p className="deck-small">Our counts: read from chain state, 21 Nov 2026. Proofs of personhood show a unique human, not one who can be held to account.</p>
  </Slide>,

  <Slide key="marks" kicker="What it does">
    <h2 className="deck-h2">Four marks on the agent&apos;s own ERC-8004 record.</h2>
    <div className="deck-punches">
      <Punch kind="owner" value="1" title="Owner" caption="One verified person, running 1 agent." />
      <Punch kind="verifiedBy" value="CI" title="Verified by" caption="The identity provider (here, Concordium's test issuer)." />
      <Punch kind="traceable" value="2 of 3" title="Traceable" caption="A court order and 2 of 3 privacy guardians can name the owner." />
      <Punch kind="validTo" value="2036" title="Valid to" caption="When the identity credential expires." />
    </div>
    <p className="deck-small">Live on our demo agent, ERC-8004 id 10961. No name, birth date or document is ever published.</p>
  </Slide>,

  <Slide key="how" kicker="How it works">
    <h2 className="deck-h2">Bind on Concordium, read on Base.</h2>
    <ol className="deck-steps">
      <li><strong>Bind.</strong> The agent&apos;s Ethereum key signs the key registry&apos;s bytes; the operator binds it to their verified account (CIS-8).</li>
      <li><strong>Register.</strong> The agent enters the Concordium Agent Registry (CIS-8004), linked to that key, with a card naming its ERC-8004 id.</li>
      <li><strong>Verify.</strong> Quorrel&apos;s attester checks binding, registry entry, card hash, identity credential and Base ownership.</li>
      <li><strong>Mark.</strong> It writes the four marks into ERC-8004&apos;s Reputation Registry, evidence inside the mark, hash-checked.</li>
      <li><strong>Gate.</strong> Any Base contract calls <code>QuorrelGate.isAnswerable(id)</code>. Revoke on Concordium, or sell the agent: the answer becomes no.</li>
    </ol>
  </Slide>,

  <Slide key="proof" kicker="It works">
    <h2 className="deck-h2">Running for real on both chains.</h2>
    <ul className="deck-proof">
      <li>First mark: demo agent bound and registered on Concordium (token 1561), marked on Base 12 seconds later. <a href={`${BS}/tx/0x169e71eab4dec09bdf5a9ccd30ac8e9c2f5ed01f4a9435dd8f7d2f1c4b456c45`}>0x169e…6c45</a></li>
      <li>Revoke demo, first run: key unlinked on Concordium (<a href={`${CCDX}/transaction/9d9c9b08c84c0a873b9401f220c509caf51b6cdd59730e0caae5c9cf3123802e`}>9d9c…802e</a>), mark withdrawn on Base (<a href={`${BS}/tx/0x7a7e00cbb9f31bb251a021ea15b7fbd33fb29e4c19d9d402b1355cec7b5511c3`}>0x7a7e…11c3</a>), gate refused, relinked, re-marked (<a href={`${BS}/tx/0xc790f51d5bd6ee76fee9a03b16cc7a06ad57fbf19cbe87a02fef196677fcdece`}>0xc790…dece</a>).</li>
      <li>Contracts verified (Sourcify exact match): QuorrelGate <a href={`${BS}/address/0xFbDf308A4EC6963BADBC0ae2b0dDA9a205f439ef`}>0xFbDf…39ef</a>, BountyBoard <a href={`${BS}/address/0x7D7400DE06DbaC18c3118d92622CA2D9C06d02c4`}>0x7D74…02c4</a>.</li>
      <li>Any visitor can press &ldquo;Run the revoke demo&rdquo; on quorrel.vercel.app/agents/10961 and watch it cross, no wallet needed.</li>
    </ul>
  </Slide>,

  <Slide key="components" kicker="Concordium components">
    <h2 className="deck-h2">Remove any one and Quorrel stops.</h2>
    <table className="deck-table">
      <tbody>
        <tr><th>Concordium ID</th><td>The marks are the owner&apos;s credential: provider, guardians, threshold, expiry.</td></tr>
        <tr><th>CIS-8 key registry</th><td>Proves the Ethereum key belongs to the verified account.</td></tr>
        <tr><th>CIS-8004 Agent Registry</th><td>The public, revocable record; revocations are mirrored to Base.</td></tr>
        <tr><th>Agent Registry MCP server</th><td>Builds every operator transaction (checked before signing) and serves the attester&apos;s reads.</td></tr>
        <tr><th>x402 on Concordium</th><td>A paid live re-check of any agent, priced in CCD, for agents that want more than the cached verdict.</td></tr>
      </tbody>
    </table>
  </Slide>,

  <Slide key="hostile" kicker="Made to be attacked">
    <h2 className="deck-h2">What Quorrel refuses.</h2>
    <ul className="deck-proof">
      <li>A stranger writing the same tag on Base: ignored, only Quorrel&apos;s validator counts.</li>
      <li>Selling or transferring the agent: the mark is void in the same block.</li>
      <li>A key bound to another account, a changed card, an expired credential: no mark, or the mark is withdrawn.</li>
      <li>A transaction builder answering for another key, card or contract: refused before the wallet opens.</li>
      <li>A card URL pointing inside our network: refused (https only, public addresses, pinned DNS).</li>
    </ul>
    <p className="deck-small">Threat model with 29 findings; 30 contract tests plus 4 fork tests on the live ERC-8004 registries, 145 attester tests, 43 web tests.</p>
  </Slide>,

  <Slide key="mainnet" kicker="Path to mainnet">
    <h2 className="deck-h2">From one attester to no trusted party.</h2>
    <ol className="deck-steps">
      <li><strong>Now.</strong> Testnet, one attester key; every mark carries evidence anyone can re-check on Concordium.</li>
      <li><strong>Mainnet.</strong> Both registries already exist on mainnet (CIS-8004 <code>10082,0</code>; ERC-8004 on Base). The same code points at them.</li>
      <li><strong>k of n attesters.</strong> Independent operators each write marks; the gate requires several.</li>
      <li><strong>Zero-knowledge proof.</strong> A proof of Concordium state verified on Base removes the attester entirely.</li>
    </ol>
    <p className="deck-small">First users: ERC-8004 marketplaces and bounty boards that need a liable counterparty before they pay an agent.</p>
  </Slide>,

  <Slide key="try" kicker="Try it">
    <h2 className="deck-h2">Check any agent. Break it if you can.</h2>
    <ul className="deck-proof">
      <li>Site: <a href="https://quorrel.vercel.app">quorrel.vercel.app</a>. Check an agent by id, or press &ldquo;Run the revoke demo&rdquo; on agent 10961.</li>
      <li>Agents: MCP server at <code>quorrel-attester.onrender.com/mcp</code> (check_agent, list_marks, deep_check).</li>
      <li>Contracts: <code>QuorrelGate.isAnswerable(agentId)</code> on Base Sepolia.</li>
      <li>Code, judge tour and every claim with file and line: github.com/whatsgood200/quorrel</li>
    </ul>
    <p className="deck-quote">Self and World prove a unique human. Quorrel proves an answerable one.</p>
  </Slide>,
];

export function Deck() {
  const [i, setI] = useState(0);
  // The address is written only after it has been read once, so "/deck#5" is not overwritten with "#1" on load.
  const hashRead = useRef(false);
  const go = useCallback((n: number) => setI(Math.max(0, Math.min(SLIDES.length - 1, n))), []);

  // "#3" opens slide 3, on first load and whenever only the hash changes (which does not reload the page).
  useEffect(() => {
    const fromHash = () => {
      const n = Number(window.location.hash.slice(1));
      if (Number.isInteger(n) && n >= 1 && n <= SLIDES.length) setI(n - 1);
      hashRead.current = true;
    };
    const t = setTimeout(fromHash, 0);
    window.addEventListener("hashchange", fromHash);
    return () => {
      clearTimeout(t);
      window.removeEventListener("hashchange", fromHash);
    };
  }, []);

  useEffect(() => {
    if (hashRead.current && window.location.hash !== `#${i + 1}`) window.history.replaceState(null, "", `#${i + 1}`);
    const onKey = (e: KeyboardEvent) => {
      if (["ArrowRight", "PageDown", " "].includes(e.key)) { e.preventDefault(); go(i + 1); }
      if (["ArrowLeft", "PageUp"].includes(e.key)) { e.preventDefault(); go(i - 1); }
      if (e.key === "Home") go(0);
      if (e.key === "End") go(SLIDES.length - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [i, go]);

  return (
    <div className="deck" aria-roledescription="slide deck">
      <div className="deck-stage" aria-live="polite">{SLIDES[i]}</div>
      <div className="deck-print" aria-hidden="true">{SLIDES}</div>
      <nav className="deck-nav" aria-label="Slides">
        <button onClick={() => go(i - 1)} disabled={i === 0} aria-label="Previous slide">←</button>
        <span>{i + 1} / {SLIDES.length}</span>
        <button onClick={() => go(i + 1)} disabled={i === SLIDES.length - 1} aria-label="Next slide">→</button>
      </nav>
    </div>
  );
}
