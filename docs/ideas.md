# Idea candidates (rev 2, 19 Nov 2026)

**Chosen: idea A, built under the name Quorrel** (Right, 19 Nov). "Countermark" below is the working title.

Rev 1 (generic reviews, pay-per-row, audit proxy) was dropped. Those are the ideas any AI brainstorm hands out, so other entrants likely have them. Rev 2 starts from our own survey of the live registry, which other entrants have not published.

## Our survey of the Agent Registry (19 Nov 2026, ~19:40 UTC)
Source: the official indexer `https://agent-registry-indexer.concordium.com` (all records), plus a random sample of Agent Cards fetched and hashed. Scripts: `scripts/survey/pull.py`, `scripts/survey/cards.py` (seed 7).

| | Mainnet | Testnet |
|---|---|---|
| Agents registered | 5,176 | 1,308 |
| Distinct owner accounts | 114 | 127 |
| Largest single owner | 1,430 agents | 247 |
| Share held by top 6 owners | 75% | |
| Agents linked to another chain (CIS-8 external_reference) | ~~0~~ **2,464 (48%)**, 37 owners, 596 Ethereum keys | ~~0~~ **230**, 38 owners, 34 Ethereum keys |
| CIS-8 key bindings in the indexer | 1 empty record | 1 empty record |
| Revoked | 9 | 244 |
| Card sample | 400 | 300 |
| Card unreachable | 14% | 17% |
| Card hash mismatch (badge silently invalid) | 1.3% | 5.7% |
| Reachable cards declaring x402Support true | **0 of 344** | 4 of 249 |
| Reachable cards listing a callable service (A2A or MCP) | ~7% | ~7% |

What it means:
- **Correction (21 Nov):** the 19 Nov table said 0 linked. The indexer's agent records omit the link field; re-reading every agent from chain state shows 2,464 mainnet and 230 testnet agents linked. Linking is common. What is missing is the other direction: none of the first 10,000 ERC-8004 reviews on Base Sepolia mentions Concordium, so Ethereum cannot see any of these links.
- **The badge says a human exists, not how many agents that human runs.** One human vouches for 1,430 agents.
- About 15% of badges point at cards that are gone or changed.
- Almost no registered agent can be paid or called, so they are registered shells, not participants in commerce.

## A. Countermark: Concordium's human backing, readable from Ethereum (recommended)
*A countermark is the stamp an authority struck on a foreign coin to make it valid in its own territory.*
- **Problem:** ERC-8004 has 170,000+ agents, and Sybil reviewers dominate its reputation (59 to 91% in one preprint). Concordium can prove a human stands behind an agent, and half its agents already link an Ethereum or other key, but an EVM verifier cannot read Concordium, so the link is invisible where the agents do business.
- **What it is:**
  1. An existing ERC-8004 agent on Base Sepolia proves key control. This is the first real CIS-8 binding on testnet: the agent signs canonical bytes with `ethereum-personal-sign`, and the signature is verified on chain.
  2. It gets a CIS-8004 entry with an `external_reference` and the Verified by Concordium badge.
  3. A Countermark validator writes the result into **ERC-8004's own Validation Registry** on Base Sepolia: score, evidence URI and the Concordium token address. Any Ethereum agent or explorer then sees "human-backed" without knowing Concordium exists.
  4. Each attestation costs an x402 payment on Concordium, with fees sponsored.
  5. A revocation on Concordium is mirrored to Ethereum.
- **Hero moment:** a plain EVM agent page on Base Sepolia shows the Concordium countermark. When the owner revokes it on Concordium, the mark goes red on Ethereum.
- **Scores on:** identity (CIS-8 proof plus badge), registry (the first cross-chain link), payments (paid, sponsored attestations). The path to production is concrete: mainnet contracts 10082/10081 plus Base mainnet, and selling to ERC-8004 operators.
- **Opener (corrected):** "Half of Concordium's 5,176 agents link a key on another chain. Ethereum cannot see any of it."
- **Risks:**
  - CIS-8 builders on testnet, and the `external_reference` schema is undocumented. Spike: run `tools/list` and one testnet binding (2 hours).
  - The ERC-8004 Validation Registry address on Base Sepolia needs confirming. Fallback: deploy the reference contracts ourselves.
- **Name check:** no blockchain-identity project uses it. There is a 0-star AI provenance toolkit called Countermark (bopose/countermark), and npm `countermark` is free. Alternative with no collisions at all: **Exequatur**, the legal recognition of a foreign act, though it is harder to say.

## B. Habeas: produce the human behind an agent
*Habeas corpus means "produce the body"; this tool produces the accountable human.*
- **Problem:** when an agent cheats you, "a verified human stands behind it" is useless unless you know how to reach that human. Concordium is the only chain with a protocol-level lawful route (Privacy Guardians, a court order, then the IDP), and nobody explains or packages it.
- **What it is:** paste an agent's badge, Concordium account or (via CIS-8) an EVM address. Habeas returns an accountability statement:
  - owner account and fleet size ("this human runs 1,430 agents")
  - the identity provider that verified them, and the IDP's jurisdiction
  - the Privacy Guardian set and threshold
  - the court orders a disclosure would need
  - an evidence bundle of the agent's x402 payments and actions, hashed and anchored on chain with a timestamp, ready for a lawyer
  
  Merchants and agents call it over MCP before accepting a counterparty.
- **Hero moment:** a refund-scam agent. Habeas produces a court-ready packet in 20 seconds, and the anchor proves the evidence existed before the dispute.
- **Scores on:** identity, the deepest use of Concordium's unique feature. Registry is solid. Payments come in through the receipts. Usefulness is easy to explain to judges.
- **Risk:** confirm that account credentials expose the IDP index and the anonymity revokers (Privacy Guardians) over gRPC. I believe they do (`ipIdentity`, `arData`). Spike: 1 hour.
- **Name check:** no blockchain or agent project uses it. Existing repos are corpus tools and one agent-requirements tool.

## C. Shingle: make a badged agent hireable in one command
*To "hang out your shingle" is to open for business.*
- **Problem:** 0 of 344 reachable mainnet cards accept x402, and ~93% list no callable endpoint.
- **What it is:** `npx shingle up` wraps an existing agent's tools behind an x402 paywall on Concordium (PLT, sponsored fees, our own facilitator). It rewrites the Agent Card (services, `x402Support: true`) and re-pins the hash so the badge stays valid. A watchdog re-hashes the card and alerts before the badge breaks, since 15% are already broken.
- **Scores on:** payments and registry. Identity is thin. It is a strong developer-tool path to production.
- **Risk:** it overlaps x402 work by counterparty-guard and kuasa, and the demo is less dramatic.
- **Name check:** no agent or blockchain collisions.

## Recommendation
A, Countermark. It fills the one hole the hackathon's own headline promises and nobody has filled, it is backed by a number we measured, and it is the hardest to copy because it spans two chains and two registry standards.

B, Habeas, is the strongest pure-Concordium story and could become A's "what happens when it goes wrong" screen.

C's card watchdog is a cheap add-on to either.

## Built elsewhere (research 19 Nov, per the rule in AGENTS.md section 14)

### Human backing for ERC-8004 agents (Countermark's space)
- **Self Agent ID** (Self Protocol, Celo): proof-of-human extension to ERC-8004. A ZK passport proof plus a nullifier mints a soulbound agent NFT, one agent per human by default, implementing all three registries. https://github.com/selfxyz/self-agent-id , https://docs.self.xyz/docs/agent-id/overview/
- **World AgentKit** (World, March 2026, still beta): a human delegates a World ID (Orb iris) proof to an agent, tied to Coinbase x402 payments. https://www.coindesk.com/tech/2026/03/17/sam-altman-s-world-teams-up-with-coinbase-to-prove-there-is-a-real-person-behind-every-ai-transaction
- **agent-passport** (community, Base): World ID plus ERC-8004 plus a soulbound badge, max 3 agents per human. https://github.com/eltociear/agent-passport
- **What none of them do:** they prove a *unique* human, not an *answerable* one. No legal route leads from the agent back to a liable person, they do not reuse a regulated KYC already done elsewhere, and none carries an identity from another chain into ERC-8004's canonical registries with revocation mirrored.

### Sybil-resistant agent reputation (Vouch's space): crowded
Ethos (Base, staked vouching, slashable humanity attestations), RNWY Sybil X-Ray (150,000+ agents indexed across 12 chains), AgentVeil (EigenTrust over ERC-8004), 8k4 (107k agents scored), Helixa (Cred Score), MainStreet Trust Oracle, Verity Protocol, a stake-weighted bonding reference implementation, and Azeth. The empirical study finds 81% of valid ERC-8004 service agents carry Sybil-flagged feedback.

## Vouch vs Countermark (verdict)
**Countermark is more impressive for this event.**
1. **Fit:** it delivers the hackathon's own headline, "prove everywhere". Linking keys is common (2,464 mainnet agents), but making the link readable and enforceable on Ethereum is not done (0 Concordium mentions in the first 10,000 ERC-8004 reviews on Base Sepolia).
2. **Depth:** two chains, two registry standards, an on-chain signature check, x402 and revocation propagation. Vouch is one contract plus a review UI.
3. **Field:** Vouch enters a market with 9+ funded or indexed reputation projects. Its key mechanism, one review per human, is weak on Concordium because there is no native nullifier (one identity can open many accounts).
4. **Story against the incumbents:** "Self and World prove a unique human. We prove an answerable one."

To stay ahead of Self Agent ID and World AgentKit, Countermark's attestation should carry what only Concordium has:
- the identity provider and jurisdiction
- that a lawful disclosure route exists (Privacy Guardians plus a court order)
- the owner's fleet size, public and honest (one Concordium owner runs 1,430 agents, where Self caps at one)

It should also be revocable from Concordium in one action. This absorbs the best part of Habeas.

## Invented names (collision check 19 Nov)
| Name | GitHub repos with the name | npm |
|---|---|---|
| **Quorrel** | 0 | free |
| **Torvane** | 2 (unrelated personal sites) | free |
| **Nimbrel** | 1 (a studio placeholder) | free |
| **Calyth** | 4 (empty or unrelated) | free |
