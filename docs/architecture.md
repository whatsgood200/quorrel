# Quorrel architecture (Phase 1 draft)

```mermaid
flowchart LR
  subgraph Operator["Operator (browser)"]
    MM["MetaMask<br/>agent EVM key"]
    CW["Concordium Wallet<br/>verified identity"]
    APP["Quorrel web app<br/>Next.js"]
  end

  subgraph Concordium["Concordium testnet"]
    CIS8["CIS-8 key registry<br/>12801,0"]
    REG["CIS-8004 agent registry<br/>12802,0"]
    CRED["Account credential<br/>IDP, guardians, threshold, validTo"]
    FAC["x402 facilitator<br/>sponsors fees"]
  end

  subgraph Quorrel["Quorrel backend"]
    ATT["Attester<br/>watch, verify, mirror"]
    EVD["Evidence store<br/>hashed JSON"]
    API["Check API, x402 paid<br/>and MCP server"]
  end

  subgraph Base["Base Sepolia"]
    ID["ERC-8004 IdentityRegistry<br/>0x8004A818..."]
    REP["ERC-8004 ReputationRegistry<br/>0x8004B663..."]
    GATE["QuorrelGate + BountyBoard"]
  end

  MM -- "personal_sign canonical bytes" --> APP
  APP -- "registerExternalKey" --> CW --> CIS8
  CW -- "register / setExternalReference (Cis8)" --> REG
  REG -- "checks binding" --> CIS8
  ATT -- "finalized events, agent_of, owner_of_key" --> REG
  ATT -- "getAccountInfo" --> CRED
  ATT -- "ownerOf / agentWallet check" --> ID
  ATT --> EVD
  ATT -- "giveFeedback / revokeFeedback<br/>tag quorrel/answerable" --> REP
  GATE -- "readFeedback filtered to Quorrel validator" --> REP
  API -- "x402 exact, CCD" --> FAC
  API --> EVD
```

## Components
- **Web app** (Next.js, Vercel): operator flow, public check pages, Atlas. Every chain call goes through typed adapters in `lib/adapters/*` (mock in Phase 2).
- **Attester** (Node, long-running on a small VM or Fly/Railway): subscribes to finalized Concordium blocks over gRPC, falls back to indexer polling, and stores a cursor in Postgres. It holds the Base validator key (host secret, never in the repo) and is idempotent: one active mark per (agentId, Concordium token).
- **Evidence JSON:** Concordium token address, CIS-8 binding tx, owner account, IDP id and name, guardian ids, threshold, validTo, fleet size, card hash, block hash and height. Its SHA-256 goes into `feedbackHash`, so anyone can re-verify against Concordium with our open script.
- **Contracts:** `QuorrelGate.sol` (library and modifier: answerable if the latest Quorrel feedback with tag `quorrel/answerable` is active and value 100) and `BountyBoard.sol` (demo). Foundry, with fuzz and invariant tests.
- **Payments:** `@x402/concordium` server, client and facilitator. Deep checks are priced in CCD and fees are sponsored by the facilitator account.
- **Agent door:** MCP server (`check_agent`, `deep_check`).

## Trust model (stated in the README)
Quorrel's attester is a trusted relay on testnet. Every mark links to evidence anyone can re-check directly on Concordium. Path to production: k-of-n independent attesters, then a ZK light-client proof of Concordium state verified on Base.
