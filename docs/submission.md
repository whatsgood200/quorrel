# Concordium Trusted Agents Hackathon submission: Quorrel

Deadline: Wed 9 Dec 2026, 23:59 UTC. Checkpoint 1: Sun 22 Nov 2026, 23:59 UTC.
Submitted 29 Nov 2026. Edits stay open until the cutoff (View / Edit Submission on the checkpoint).

Every field below is a draft for Right to confirm before pasting.

## Event class

- [x] Sponsor stack event: scored on a checkable build using Concordium's tools. Lead with proof.

## Checkpoint 1 (due 22 Nov, 23:59 UTC)

**Project name:** Quorrel
**Team:** Righteous Oyewole
**Short idea (paste as is):**
Quorrel makes an Ethereum agent answerable to a verified person. An operator binds their ERC-8004 agent's key to their verified Concordium account (CIS-8) and registers it in the Concordium Agent Registry (CIS-8004). Quorrel's attester checks the binding and the owner's identity credential on Concordium, then writes the result into ERC-8004's own Reputation Registry on Base, where any contract can read it through QuorrelGate. Revoking on Concordium removes the mark on Base. 48% of mainnet registry agents already link a key on another chain, but Ethereum cannot read the link today; Quorrel carries it across.

## Platform state (29 Nov 2026)

- Project **Quorrel** created on the Encode platform 29 Nov (Checkpoint 1, due 22 Nov, was missed; the platform still let us create it).
- The final checkpoint ("Checkpoint 2/2: Final Submissions", deadline Thu 10 Dec 00:59 GMT+1 = 9 Dec 23:59 UTC) asks for exactly these fields: **Description · Code · Demo Video · Testnet link · Which Concordium components does your project use? · Your path to mainnet · Slides · Live Demo**. Submit with the "Submit Now" button only when every field is final and Right has confirmed it.
- Slides: https://quorrel.vercel.app/deck (nine slides, arrow keys; browser print gives a PDF, one slide per page). Still to produce: the Demo Video.
- Checked 29 Nov: CertiK's grey-box audit (Dec 2025 to May 2026, report 15 May 2026, 13 findings: 10 fixed, 3 acknowledged) covered the Concordium chain and node. Neither Concordium's article (https://www.concordium.com/article/security-for-the-agentic-economy-what-the-certik-audit-proved) nor CertiK's profile (https://skynet.certik.com/projects/concordium) mentions the Agent Registry contracts. README and limits now say exactly that.

## The eight form fields, final text (29 Nov 2026)

**Description**

Quorrel makes an Ethereum agent answerable to a verified person.

ERC-8004 gives AI agents an identity and a reputation on Ethereum, but anyone can leave feedback, and proofs of personhood show a unique human, not one who can be held to account. Concordium accounts carry exactly that, and 48% of the agents in Concordium's mainnet Agent Registry already link a key on another chain. Ethereum cannot read any of it: none of the first 10,000 ERC-8004 reviews on Base Sepolia mention Concordium (our scan, read from chain state).

Quorrel carries the link across. The operator signs the CIS-8 canonical bytes with their agent's Ethereum key, binds it to their verified Concordium account and registers the agent in the Agent Registry (CIS-8004), from Concordium Wallet for Web. Quorrel's attester checks the binding, the registry entry, the agent card and the owner's identity credential on Concordium, then writes four marks into ERC-8004's own Reputation Registry on Base: one verified owner running N agents, the identity provider, k of n privacy guardians who can name the owner with a court order, and the credential's expiry. Any Base contract asks QuorrelGate.isAnswerable(id); revoke or unlink on Concordium, or sell the agent on Base, and the answer becomes no.

It runs today: a real operator bound and registered the Tallyfin agent with two wallets and the mark landed on Base 11 seconds later; any visitor can press "Run the revoke demo" and watch a revocation cross both chains; a paid x402 deep check settled in CCD; agents can ask over MCP. The hardest decision: Base cannot read Concordium, so one attester relays, and every mark carries its evidence inside it so anyone can re-check it.

**Code:** https://github.com/whatsgood200/quorrel

**Demo Video:** https://youtu.be/o4trx86UDhs

**Testnet link:** https://ccdexplorer.io/testnet/transaction/c5ae56c50c81a2bc7c818a4805052b25f53bb13e3fc8701095bbdcea408f8f16 (Tallyfin's key bound in CIS-8; its registration is https://ccdexplorer.io/testnet/transaction/b9b0062d13e3ce263ded591903c5b8633cc7fe2c84de8fafbc28870b546ddbe3 ; every transaction is in deployments.md)

**Which Concordium components does your project use?**
- Concordium ID: the owner's identity credential (identity provider, privacy guardians, threshold, expiry) is read for every mark.
- Agent Registry: CIS-8 key registry (binds the agent's Ethereum key to the verified account) and CIS-8004 (the public, revocable registry entry; revocations are mirrored to Base).
- Agent Registry MCP server: builds every operator transaction (each one checked before the wallet signs) and serves the attester's registry reads.
- x402 on Concordium with sponsored transactions: a paid live re-check priced in CCD, with the fee paid by our facilitator.

**Your path to mainnet:** Both sides exist on mainnet today (CIS-8004 at 10082,0; ERC-8004 on Base), so the same code points at them. The trust path: one attester now, with evidence anyone can re-check; then k of n independent attesters that the gate requires together; then a zero-knowledge proof of Concordium state verified on Base, which removes the attester. First users: ERC-8004 marketplaces and bounty boards that need a liable counterparty before they pay an agent, plus agents that check each other over MCP.

**Slides:** https://quorrel.vercel.app/deck

**Live Demo:** https://quorrel.vercel.app (no wallet needed: check agent 10960, or press "Run the revoke demo" on agent 10961; three-minute judge tour in JUDGES.md)

## Final portal fields

**Project name:** Quorrel
**Tagline:** Ethereum agents that answer to a verified person.
**Live product:** https://quorrel.vercel.app
**Repository:** https://github.com/whatsgood200/quorrel (public before submitting)
**CCDExplorer link:** https://ccdexplorer.io/testnet/transaction/c5ae56c50c81a2bc7c818a4805052b25f53bb13e3fc8701095bbdcea408f8f16 (Tallyfin's CIS-8 key binding; registration https://ccdexplorer.io/testnet/transaction/b9b0062d13e3ce263ded591903c5b8633cc7fe2c84de8fafbc28870b546ddbe3)
**Deployed on:** Concordium testnet (CIS-8004 `<12802,0>`, CIS-8 `<12801,0>`) and Base Sepolia (84532). Addresses: `deployments.md`.
**Judge access:** no wallet or sign-in. Check any ERC-8004 agent by id; press "Run the revoke demo" on our demo agent to watch a real revocation cross both chains; call the MCP server with the curl in `JUDGES.md`.

**Description (draft, about 330 words):**

Quorrel: Ethereum agents that answer to a verified person.

ERC-8004 gives AI agents an identity and a reputation on Ethereum, but anyone can leave feedback, and one study found Sybil-flagged feedback on 81% of valid ERC-8004 service agents. Proofs of personhood show a unique human, not one who can be held to account. Concordium accounts carry exactly that, and 48% of the agents in Concordium's mainnet Agent Registry already link a key on another chain. Ethereum cannot read any of it: none of the first 10,000 ERC-8004 reviews on Base Sepolia mention Concordium.

Quorrel carries the link across. The operator signs the CIS-8 canonical bytes with their agent's Ethereum key, binds it to their verified account and registers the agent in CIS-8004, all from Concordium Wallet for Web. Quorrel's attester verifies the binding, the registry entry, the agent card and the owner's identity credential on Concordium, then writes four marks into ERC-8004's own Reputation Registry on Base: one verified owner running N agents, the identity provider, k of n guardians who can name the owner with a court order, and the credential's expiry. QuorrelGate lets any Base contract refuse unanswerable agents in one call. Revoke or unlink on Concordium, or sell the agent on Base, and the gate says no.

How it is built:
- Concordium ID, CIS-8 and CIS-8004 are the source of every mark; the attester mirrors revocations to Base.
- The hosted Agent Registry MCP server builds the operator's transactions; the site checks each one and the wallet serializes it with the contract's own schema.
- An x402 deep check, priced in CCD, re-verifies an agent live; an MCP server lets agents ask before they pay or hire.
- Hardest decision: Base cannot read Concordium, so one attester relays, and every mark carries its evidence inside it so anyone can re-check it.

Challenges: the registry indexer omits link fields, so our first survey count was wrong; we re-read every agent from chain state and published the correction.

Next: k-of-n attesters, then a ZK proof of Concordium state on Base; mainnet registries; outside operators.

**Built in the window (19 Nov to 9 Dec 2026):** everything in the repository.
**Pre-existing work:** none of ours. Concordium's registry contracts and MCP server, the ERC-8004 registries and the x402 packages are third-party.
**AI tools used:** AI coding assistance, reviewed and tested by the team.

## Each judging criterion (verbatim, no weights published)

- **"Depth of integration: how meaningfully the project uses Concordium identity, the Agent Registry and agent payments."** Identity credential read for every mark; CIS-8 binding and CIS-8004 registration written by the operator; revocation mirrored to Base; MCP builders used and checked; x402 deep check in CCD. Evidence: `JUDGES.md` sponsor table.
- **"A credible path to production: a believable route from testnet build to mainnet and real users."** Mainnet registries exist on both sides today. Steps: k-of-n attesters, then a ZK proof of Concordium state on Base (`docs/decisions/002-attester-trust-model.md`). Users: ERC-8004 marketplaces and bounty boards that need a liable counterparty.
- **"It works: a clear end-to-end demo of the core flow."** Bind, register and mark run live with real wallets (Tallyfin); revocation crosses both chains live (revoke demo); refused claims shown; every transaction linked (`deployments.md`, video).
- **"Usefulness: a real problem, solved for real people or agents."** One call (`isAnswerable`) or one MCP tool (`check_agent`) before paying or hiring an agent.

## Videos

Shot list: [video-shotlist.md](video-shotlist.md).

| Video | Limit | Length | Link | Tested in a private window |
|---|---|---|---|---|
| Demo | 3:00 | 2:20 | https://youtu.be/o4trx86UDhs | yes (oEmbed answers without sign-in, 29 Nov) |

## Submitted (29 Nov 2026)

Sent on Encode with the eight fields above. Components ticked: Concordium ID / Verify and Access, Agent Registry & Verified by Concordium badge, x402 payments, Sponsored transactions, Agent Registry MCP server. The Description field also carries the no-wallet demo line; the Testnet link's access note carries the registration transaction; the Slides note says arrow keys. No challenge or track was added (optional on the form).

## Before pressing submit

Run AGENTS.md Section 15 and paste the pass or fail result here.
