# Quorrel: Phase 1 plan (19 Nov 2026, for Right's approval)

## One line
Quorrel helps an agent running on Ethereum prove that a regulated, answerable human stands behind it, readable by any EVM contract or agent, without moving the agent off its chain.

## Five-question test
1. **Who has the problem?** Two sides.
   - *Operators* of ERC-8004 agents on Base and other EVM chains (about 107k to 170k agents indexed) whose agents get no trust because reputation there is mostly Sybil feedback. 81% of valid service agents carry Sybil-flagged feedback (arXiv 2606.26028).
   - *Counterparties*: EVM contracts, marketplaces and agents that must decide whether to let an unknown agent claim a job, borrow or get paid.
2. **How painful?** A counterparty today has only wallet age, Sybil-polluted scores or proof-of-uniqueness (Self, World). None names a party who can be held liable if the agent defrauds you. The EU AI Act Art. 12 era (2027+) pushes businesses toward an accountable operator.
3. **How do they cope today?** Allowlists and manual vetting, the scoring oracles (RNWY, 8k4, MainStreet), Self Agent ID (Celo, passport ZK, one agent per human) and World AgentKit (Orb iris, beta). All prove a unique human or a score; none gives a lawful route to a liable owner. Inside Concordium, linking is common but one-way: 2,464 of 5,176 mainnet agents (48%) link a key on another chain, 596 of them Ethereum keys, yet none of the first 10,000 ERC-8004 reviews on Base Sepolia mentions Concordium (our surveys, 21 Nov). Ethereum contracts cannot read the link.
4. **Our angle:** Concordium already has KYC by regulated identity providers, plus a court-order disclosure route (Privacy Guardians, 2-of-3 threshold), and its registry can bind Ethereum keys (CIS-8). Quorrel carries that fact onto Ethereum's own ERC-8004 registry. Line: *Self and World prove a unique human. Quorrel proves an answerable one.*
5. **Can we build a convincing version?** Yes. Every link was proven on 19 Nov (`docs/spikes.md`): CIS-8 binding dry-run passes on testnet, the registry enforces bind-before-reference, credentials expose IDP, guardians, threshold and expiry, ERC-8004 registries are live on Base Sepolia, and `@x402/concordium` supports CCD.

## Specific user, device and situation
**Primary (demo protagonist):** Dami runs "Ledgerline", a bookkeeping agent with an ERC-8004 identity on Base. A Base bounty board lets only accountable agents claim paid jobs. Dami sits at a laptop with MetaMask (holding the agent's key) and the Concordium Wallet for Web (a verified identity from an IDP). Goal: get Ledgerline accepted without moving it off Base and without revealing who Dami is.

**Secondary (one call, no UI):** an EVM agent or contract about to transact. It calls `QuorrelGate.isAnswerable(agentId)` on Base, or the paid MCP/x402 deep check, and gets yes or no plus evidence.

## Done statement
A user can take an existing ERC-8004 agent on Base Sepolia, bind its key to their verified Concordium testnet account, and within a minute see an "answerable" countermark on that agent in ERC-8004's own Reputation Registry. Any Base contract then accepts the agent. Revoking on Concordium removes the mark on Base, and the next call is refused.

## Hero moment
On the bounty board (Base Sepolia), Ledgerline's claim is **refused**: "no answerable owner". Dami binds the key (one MetaMask signature, two Concordium wallet approvals). About 30 seconds later the Base page flips to **Answerable · verified by Digital Trust Solutions · traceable with court order (2 of 3 guardians) · owner runs 1 agent**, and the claim succeeds. Dami clicks Revoke on Concordium. The mark on Base turns red, and the next claim is refused on screen.

**System behind it:** CIS-8 `registerExternalKey` (on-chain secp256k1 check), then CIS-8004 `register` or `setExternalReference` with a `Cis8` reference. The Quorrel attester watches finalized Concordium blocks, re-verifies binding, badge and card hash, reads the owner's credential (IDP, guardians, threshold, validTo, fleet size), publishes an evidence JSON (hash pinned), then calls ERC-8004 `giveFeedback(agentId, 100, 0, "quorrel/answerable", ...)` from the Quorrel validator key on Base Sepolia. On revoke, transfer, unbind or credential expiry it calls `revokeFeedback`. `QuorrelGate` reads the Reputation Registry filtered to Quorrel's validator address.

## MoSCoW
**Must**
- Operator web flow: connect both wallets, sign canonical bytes (MetaMask `personal_sign`), submit CIS-8 bind, register or link the CIS-8004 agent with a `Cis8` reference, publish the Agent Card with the badge extension, pin the hash.
- Attester service: watch, verify, read credential, write evidence, `giveFeedback` on Base Sepolia, and mirror revocation (`revokeFeedback`).
- `QuorrelGate` Solidity library plus the demo `BountyBoard` contract on Base Sepolia (Foundry tests, fuzz on the gate, an attack test per threat finding).
- Public check page: paste an EVM address, agentId or Concordium badge and get the answerability report. No wallet needed (judge path).
- x402 on Concordium: paid deep-check API (CCD, sponsored by our facilitator). Agents pay per check.
- Hostile cases on screen: an unbound key is refused, a replayed signature for another account is refused, revocation is propagated, an expired credential is refused.

**Should**
- MCP server `quorrel` with `check_agent`, plus a paid `deep_check` through x402, so other agents can query it.
- Agent-initiated issuance: the agent pays the issuance fee over x402 from its own wallet, and Quorrel then mirrors the mark.
- Live "Atlas" stats page from the indexer (agents, owners, cross-chain links, broken badges) that tracks our survey numbers over time.
- Solana path (CIS-8 `solana-ed25519`), shown working with one agent.

**Could**
- Our own deployment of the reference ERC-8004 ValidationRegistry as a second write target.
- Card-hash watchdog alerts for operators (15% of badges are broken today).
- Multiple attesters (k-of-n validator keys) for the production path.

**Won't (this build)**
- Trustless relay (a ZK light-client proof of Concordium state on Base). Named in the path to production.
- Mainnet deployment, Protocol-Level Locks, or any claim of EU AI Act compliance.

## Main journey (numbered screens)
1. **Landing:** the claim, live Atlas numbers, a "Check an agent" box and "Make my agent answerable".
2. **Check result** (no wallet): answerable or not, with evidence (IDP, guardians, threshold, validTo, fleet size, Concordium tx, Base tx).
3. **Connect:** MetaMask (Base Sepolia, agent key) and Concordium Wallet for Web (testnet). Wrong-network and missing-wallet states.
4. **Pick agent:** list the ERC-8004 agents owned by the connected EVM address (IdentityRegistry), or paste an agentId.
5. **Bind key:** show the exact canonical bytes; MetaMask signs; the Concordium wallet submits CIS-8 `registerExternalKey`. Pending, finalized, rejected and user-rejected states.
6. **Register on Concordium:** create or link the CIS-8004 agent with a `Cis8` reference; build, host and pin the Agent Card with the badge.
7. **Countermark issued:** a live tracker (Concordium finalized, then attester verified, then Base tx mined) ending on the Base explorer link.
8. **Agent page:** status, evidence, history, Revoke button (Concordium tx), and the mirrored revoke on Base.
9. **Bounty board demo** (Base Sepolia): claim refused, then accepted after the mark, then refused after revoke.
10. **Developers:** `QuorrelGate` snippet, MCP config, x402 deep-check curl.

## Riskiest unknowns and fallbacks
| Risk | Spike or check | Fallback |
|---|---|---|
| Real bind-then-register sequence on testnet (only dry-run so far) | Submit with Right's funded account, day 2 | Use `setExternalReference` on an existing agent |
| Browser wallet signs CIS-8 and CIS-8004 payloads from MCP builders | Day 2 spike with `@concordium/browser-wallet-api-helpers` | Server-side signing for our demo owner account only, labelled |
| `giveFeedback` from our validator works for agents we don't own | Day 2 Base Sepolia test | Own ValidationRegistry deployment |
| Self-hosted x402 facilitator on testnet | Day 2 hello-world with CCD | Direct sponsored CCD transfer plus server-side tx verification |
| Attester liveness during judging | Health endpoint, alerts, idempotent replay from last block | Manual re-sync script, documented |
| Spillway (5 Dec) overlaps our build days | Concordium freeze moved to 6 Dec | Cut Shoulds before Musts |

## Interview questions (Right to ask 3 to 5 ERC-8004 operators or agent-marketplace builders)
1. When another agent or contract decides whether to trust yours, what does it check today, and what has that cost you (lost jobs, manual vetting)?
2. If a counterparty could see "a regulated KYC provider verified the owner, and a court can trace them, but nothing personal is shown", would you opt in for your agent? What would stop you?
3. As a marketplace or protocol, would you gate payouts on that mark? What would you pay per check, and what false-positive rate would break it for you?

## Judge access with no wallet
The check page and agent pages are public. Seeded demo agents show both answerable and revoked states. A rate-limited "Run the revoke demo" button on our own demo agent revokes and restores it with real transactions on both chains (our keys, our agent only). The bind flow is shown in the video and in `JUDGES.md`.

## Agent door
- MCP server (`check_agent` free, `deep_check` paid)
- x402 deep-check endpoint paid in CCD on Concordium testnet
- `QuorrelGate` for on-chain callers

## Timeline (today is 19 Nov; deadline 9 Dec 23:59 UTC)
| Date | Work | Gate |
|---|---|---|
| 19 Nov | Research, survey, idea, spikes, plan | Plan approval |
| 20 Nov | Live spikes (needs Right's testnet accounts), deployed skeleton, 2 to 3 design directions | |
| 21 to 24 Nov | Full UI and flow on mock adapter (Checkpoint 1 posted by 22 Nov) | UI approval, 24 Nov |
| 25 to 28 Nov | Contracts (Foundry), attester, x402 API, threat model, deploy to Base Sepolia and Concordium testnet | Threat model plus tests, 28 Nov |
| 29 Nov to 2 Dec | Connect adapters; hero path real on the deployed URL | Hero real, 2 Dec |
| 3 to 5 Dec | Light (Spillway submits 4 to 5 Dec): MCP, Atlas, Solana path if time | |
| 6 Dec | Feature freeze | |
| 6 to 8 Dec | Polish, judge pack, README, video | |
| 8 Dec | Submit (a day early) | |
| 9 Dec | Buffer, keep live through judging 10 to 11 Dec | |

## What Right needs to do
1. Approve this plan (gate).
2. Concordium Wallet for Web on Testnet: create an identity with "Concordium testnet IP" (plus a second identity from another testnet IDP if offered, to show a real provider name), create two accounts, and request CCD on both. Send the public addresses only.
3. MetaMask: a fresh account on Base Sepolia for the demo agent, plus Base Sepolia ETH from a faucet. Send the address only.
4. Post Checkpoint 1 by 22 Nov 23:59 UTC.
