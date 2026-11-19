# Idea candidates (19 Nov 2026)

## The field so far (GitHub, repos pushed since launch)
About 13 public entries. What they build:
- Badge bolted onto an existing agent: billsettle-concordium, verified-forecaster, gatekeeper-verified, gatecheck-concordium-agent, vet402-concordium-agent, mainsmarker. **Most crowded.**
- Check the payee in the registry before paying (ALLOW/REVIEW/BLOCK): counterparty-guard. **Taken.**
- Scoped spending mandates for regulated goods with Verify and Access and an x402 PLT shop: kuasa. **Taken.**
- Everything-gateway (CIS-8004, CIS-8, Web3 ID gates, x402, Merkle audit log): concordium-trustgate-a2a. Wide and thin.
- Audit trail and anchoring: mainsmarker, giskard09 anchor, trustgate. **Getting crowded.**
- Nobody is building **reputation**. CIS-8004 copies only ERC-8004's identity registry. There is no Concordium reputation or validation registry.

Useful facts from them:
- The canonical testnet CIS-8004 registry is `<12802,0>` (DSP-AID pack, kuasa).
- Entrants run the x402 facilitator in-process, with the seller sponsoring fees (counterparty-guard, kuasa), so there is no hosted facilitator to depend on.
- Concordium released `Concordium/ccd-agent-kit` on 11 Nov: CLI and MCP servers for chain queries, signing and identity proofs. It is the newest sponsor tool and no entrant uses it yet.

## A. Vouch: reviews of agents that only verified, paying humans can write (recommended)
- **Problem:** ERC-8004 reputation is mostly fake. In one preprint, 73.5% (Ethereum), 59.2% (BSC) and 90.6% (Base) of reviewers were coordinated Sybils. After removing them, 86.8% of rated Base agents had no valid feedback left. Concordium's own ERC-8004 article makes this point, but nothing answers it yet.
- **What it is:**
  - A CIS-8004 companion reputation registry: a Rust contract on testnet plus an MCP server.
  - A review is accepted only if two things hold. (1) The reviewer proves with Concordium ID, by zero-knowledge proof, that they are a unique verified human, and nothing personal is revealed. (2) They show an x402 payment receipt for that agent, so you can only rate an agent you paid.
  - Agents query `get_reputation(badge)` over MCP before dealing with another agent.
- **Hero moment:** a seller agent with fifty glowing reviews on a plain ERC-8004 listing shows 2 valid reviews on Vouch. Each fake review is refused on screen, one as a duplicate human and one with no payment.
- **Scores on:** all three judged areas (identity, registry, payments). Usefulness is clear. The path to production is a mainnet contract plus the hosted MCP.
- **Riskiest unknown:** uniqueness. Concordium proofs have no built-in nullifier, and one identity can open several accounts. Spike: the `compliant-reward-distribution` example does "one account per identity". Find how, in 2 hours. Fallback: one review per account, plus the payment requirement.
- **Second risk:** PLT and x402 setup. Fallback: pay in CCD.

## B. Verdict on Concordium: pay agents only for the work that passes
- **What it is:** we built this at NEAR HACKATHON but never submitted it (`../../_archive/2026-11-near-hackathon-verdict/`). A buyer agent buys a batch (for example, 50 invoices extracted) from a badged seller agent. A fixed test checks every row. Payment is x402, per passing row, sponsored, in a PLT stablecoin. Failed rows are re-bought from another badged seller. The settlement record is anchored on chain.
- **Scores on:** payments and registry, strongly, plus a hero moment the judges can see. Identity is weaker.
- **Risks:**
  - Pre-event work rule: the brief invites agents you already run, and we would rebuild it on Concordium and say so. Still, it is less "new" than A.
  - Escrow needs Protocol-Level Locks (not live) or a contract holding PLTs (unverified), so it would be pay-after-check rather than escrow.

## C. Flight Recorder: one line of MCP config makes any agent accountable
- **What it is:** an MCP proxy that sits between any agent (Claude, OpenAI, LangGraph) and its tools. It hash-chains every tool call and result, anchors a Merkle root on Concordium every N minutes under the agent's badge, and requires owner approval for actions above a threshold. A public page lets anyone prove that an action happened and who answers for it. The pitch: "supports EU AI Act Art. 12 record keeping", never "compliant".
- **Scores on:** registry, plus a strong "plug into the stack you already use" message (Workshop 6). Payments are thin unless x402 calls are logged too.
- **Risk:** audit trails are getting crowded (trustgate, mainsmarker), so it would win only on being drop-in.

## Recommendation
A. It is the only open niche, it uses all three judged areas, and it opens on a hard number. B's verify-then-pay loop can become Vouch's proof of payment, so its best part carries over.
