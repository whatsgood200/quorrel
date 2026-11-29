# Quorrel

**Ethereum agents that answer to a verified person.**

Of 5,176 agents in Concordium's mainnet Agent Registry, 2,464 (48%) link a key on another chain, 596 of them Ethereum keys. Ethereum cannot read that link: none of the first 10,000 ERC-8004 reviews on Base Sepolia mention Concordium (our scans, 21 Nov 2026). Quorrel carries the link across. An operator binds their ERC-8004 agent's key to their verified Concordium identity. Quorrel then writes four marks into ERC-8004's own Reputation Registry on Base, and any Base contract can refuse agents nobody answers for. Revoke on Concordium, and the mark comes off Base.

> Self and World prove a unique human. Quorrel proves an answerable one.

> **Maturity, stated up front.**
> - Networks: Concordium testnet and Base Sepolia (84532). Test tokens only.
> - Real and running: the attester (reads Concordium, writes and revokes marks on Base), the public check pages and API, the MCP server, both operator wallet flows (MetaMask, Concordium Wallet for Web), QuorrelGate and BountyBoard with tests on a fork of the live ERC-8004 registries.
> - Live since 28 Nov: contracts deployed and verified on Base Sepolia, the attester writing marks with validator `0x7c03…6dae`, and the site running every step for real (no simulated parts).
- Run on chain (29 Nov): a real operator bound and registered Tallyfin (agent 10960) with Rabby and Concordium Wallet, and the mark landed on Base 11 seconds later; the revoke demo withdrew and restored a mark on agent 10961; a paid x402 deep check settled in CCD. Not run on chain: a paid bounty claim and a claim after revocation (proven on a fork of the live registries). Every transaction: [deployments.md](deployments.md).
> - Limits: [docs/limits.md](docs/limits.md).

## Demo

| | |
|---|---|
| Live app, no wallet needed to check agents | https://quorrel.vercel.app |
| Attester API and MCP server | https://quorrel-attester.onrender.com (free host: the first call can take a minute) |
| Slides (nine, in the browser) | https://quorrel.vercel.app/deck |
| Demo video (2:20, narrated) | https://youtu.be/o4trx86UDhs |
| Judge tour, three minutes | [JUDGES.md](JUDGES.md) |
| Claims with file and line | [docs/claims.md](docs/claims.md) |
| Event | Concordium Trusted Agents Hackathon (Encode Club) |

**Team:** Righteous Oyewole. **AI tools:** built with AI coding assistance; every line is reviewed, tested and owned by the team.

## The problem

ERC-8004 gives agents an identity and a reputation on Ethereum, but feedback is open to anyone: one study found Sybil-flagged feedback on 81% of valid ERC-8004 service agents (arXiv 2606.26028). Proofs of personhood such as Self and World show a unique human, not a liable one. Concordium accounts carry exactly that: a verified identity whose owner can be named by a court order with the agreement of privacy guardians, without revealing anything else. Concordium's Agent Registry already lets an agent link its key on another chain. Ethereum contracts just cannot see it.

## What it does

1. The operator signs the Concordium key registry's canonical bytes with the agent's Ethereum key and binds it to their verified account (CIS-8).
2. They register the agent in the Concordium Agent Registry (CIS-8004), linked to that key, with a card naming the ERC-8004 agent.
3. Quorrel's attester verifies everything from Concordium state (active binding, same account, card hash, identity credential, disclosure threshold, key owns the agent on Base) and writes the mark with `giveFeedback`, evidence inside the mark.
4. `QuorrelGate.isAnswerable(agentId)` reads it on Base. Unlink or revoke on Concordium, or sell the agent on Base, and the gate says no.

The four marks: **Owner** (one verified person, running N agents), **Verified by** (the identity provider), **Traceable** (k of n guardians and a court order can name the owner), **Valid to** (credential expiry).

## Claims you can check

| Claim | Check it |
|---|---|
| Agent checks are live, read from Base Sepolia | `curl -s https://quorrel-attester.onrender.com/v1/agents/13` |
| The MCP server answers agents | see the `curl` on https://quorrel.vercel.app/developers |
| The gate ignores a stranger's forged mark, refuses after revocation and after a transfer | `cd contracts && forge test --match-contract QuorrelGate` |
| Full lifecycle against the real ERC-8004 registries (forked): forged tag ignored, owner self-mark refused, stranger claim refused, double claim refused, claim after revoke refused | `bash contracts/script/rehearse-lifecycle.sh` (with Anvil forking Base Sepolia) |
| The registry builder's transactions serialize byte for byte under the contracts' own schemas | `pnpm --filter web test` |
| Every line that enforces a rule | [docs/claims.md](docs/claims.md) |

Base Sepolia lifecycle transactions will be listed here and in [deployments.md](deployments.md) as they land.

## Traction

- Outside users: none yet.
- Measurements we took: the registry survey above, read from chain state (`scripts/survey/`), with a public correction of our first, wrong count in [docs/ideas.md](docs/ideas.md).

**Next 30 days:** deploy and run the full lifecycle on Base Sepolia; mark three outside operators' testnet agents; add a second, independent attester.

## Remove a sponsor and Quorrel stops

| Remove | What breaks |
|---|---|
| Concordium identity | Nothing to vouch with: the marks are the account's verified credential (IDP, guardians, threshold, expiry) |
| CIS-8 key registry | No proof that the Ethereum key belongs to the verified account |
| CIS-8004 Agent Registry | No public, revocable record linking the agent to its owner, and no revocation to mirror |
| Agent Registry MCP server | The site has no transaction builders for the operator flow; the attester has no registry reads |
| x402 on Concordium | No paid live re-check for agents that want more than the cached verdict |
| ERC-8004 on Base | Nowhere Ethereum contracts already look for reputation |

## How it fits the judging criteria

| Criterion (verbatim) | How Quorrel meets it |
|---|---|
| "Depth of integration: how meaningfully the project uses Concordium identity, the Agent Registry and agent payments." | Identity credential read on chain for every mark; CIS-8 binding and CIS-8004 registration written from the operator's wallet; revocation mirrored; hosted MCP builders used and checked; x402 deep check priced in CCD |
| "A credible path to production" | Mainnet registry `<10082,0>` and ERC-8004 mainnet registries exist today; the step to production is k-of-n attesters, then a ZK proof of Concordium state on Base ([decision 002](docs/decisions/002-attester-trust-model.md)) |
| "It works: a clear end-to-end demo of the core flow." | Bind, mark, claim, revoke, refused claim. The revoke half runs for any visitor on our demo agent, with no wallet |
| "Usefulness: a real problem, solved for real people or agents." | Any Base contract or agent can refuse unanswerable agents with one call or one MCP tool |

## Deployed contracts

| Contract | Network | Address |
|---|---|---|
| CIS-8004 Agent Registry (Concordium's) | Concordium testnet | `<12802,0>` |
| CIS-8 key registry (Concordium's) | Concordium testnet | `<12801,0>` |
| ERC-8004 IdentityRegistry (ERC-8004 team's) | Base Sepolia | `0x8004A818BFB912233c491871b3d84c89A494BD9e` |
| ERC-8004 ReputationRegistry (ERC-8004 team's) | Base Sepolia | `0x8004B663056A597Dffe9eCcC1965A193B7388713` |
| QuorrelGate (ours, verified) | Base Sepolia | [`0xFbDf308A4EC6963BADBC0ae2b0dDA9a205f439ef`](https://base-sepolia.blockscout.com/address/0xFbDf308A4EC6963BADBC0ae2b0dDA9a205f439ef) |
| BountyBoard (ours, verified) | Base Sepolia | [`0x7D7400DE06DbaC18c3118d92622CA2D9C06d02c4`](https://base-sepolia.blockscout.com/address/0x7D7400DE06DbaC18c3118d92622CA2D9C06d02c4) |

## Architecture

```mermaid
flowchart LR
  subgraph Operator["Operator's browser"]
    MM["MetaMask<br/>agent key"]
    CW["Concordium Wallet for Web<br/>verified account"]
    WEB["quorrel.vercel.app"]
  end
  subgraph CCD["Concordium testnet"]
    CIS8["CIS-8 key registry"]
    REG["CIS-8004 Agent Registry"]
    CRED["Account credential"]
    MCPC["Agent Registry MCP<br/>(Concordium's)"]
  end
  subgraph Q["Quorrel attester (Render)"]
    ATT["watch, verify, mirror"]
    API["check API, x402 deep check,<br/>MCP server, revoke demo"]
  end
  subgraph BASE["Base Sepolia"]
    REP["ERC-8004 ReputationRegistry"]
    ID["ERC-8004 IdentityRegistry"]
    GATE["QuorrelGate, BountyBoard"]
  end
  MM -- "signs CIS-8 bytes" --> WEB
  WEB -- "builders, checked" --> MCPC
  WEB --> CW
  CW -- "bind" --> CIS8
  CW -- "register, linked key" --> REG
  ATT -- "agent, binding" --> MCPC
  ATT -- "credential" --> CRED
  ATT -- "ownerOf" --> ID
  ATT -- "giveFeedback, revokeFeedback<br/>evidence inside" --> REP
  GATE -- "validator's latest mark" --> REP
  GATE -- "owner still the bound key" --> ID
```

More: [docs/architecture.md](docs/architecture.md); decisions with tradeoffs in [docs/decisions/](docs/decisions/); threat model with 29 findings in [docs/threat-model.md](docs/threat-model.md).

## Verification

| Suite | Result (22 Nov 2026) |
|---|---|
| Contracts: unit, fuzz, attack (`forge test`) | 30 passed |
| Contracts: fork tests on the live ERC-8004 registries (`RUN_FORK=true`) | 4 passed |
| Lifecycle rehearsal on an Anvil fork | 9 of 9 checks as expected |
| Attester (`pnpm --filter attester test`) | 136 passed |
| Web (`pnpm --filter web test`) | 32 passed |

Not tested yet: the operator flow with real wallets end to end, and the lifecycle on Base Sepolia itself (both wait for the contract deployment).

## Run it yourself

```bash
git clone https://github.com/whatsgood200/quorrel && cd quorrel
pnpm install
pnpm --filter attester test && pnpm --filter web test
cd contracts && forge test && cd ..
# Attester in dry-run (reads everything, writes nothing):
PORT=8787 pnpm --filter attester exec tsx src/index.ts
# Site reading through it:
NEXT_PUBLIC_CHAIN_ADAPTER=live-reads NEXT_PUBLIC_ATTESTER_URL=http://localhost:8787 pnpm --filter web dev
```

Settings are listed in `services/attester/src/config.ts`; secrets (`QUORREL_VALIDATOR_KEY`, `CCD_FACILITATOR_KEY`, `DEMO_CCD_KEY`) are host secrets and never in the repo.

## Security and limitations

Full list: [docs/limits.md](docs/limits.md).

- Quorrel's own code is not audited. Threat model written before deployment, with an attack test per finding. Concordium's chain was audited by CertiK (grey-box, report 15 May 2026); the Agent Registry contracts are not in that audit's published scope.
- The largest trust assumption: one attester key writes the marks. Every mark carries evidence anyone can re-check on Concordium.
- Roadmap, not built: k-of-n attesters, ZK relay, mainnet.

## Built during the event, and what existed before

- **Built in the window (19 Nov to 9 Dec 2026):** everything in this repository.
- **Pre-existing, not ours:** Concordium's Agent Registry contracts and hosted MCP server, the ERC-8004 registries, the x402 packages.

## Licence

MIT, see [LICENSE](LICENSE).
