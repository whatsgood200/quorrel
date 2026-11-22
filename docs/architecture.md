# Quorrel architecture (updated 22 Nov 2026)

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
- **Web app** (Next.js 16, Vercel): public check pages, Atlas, the operator flow and the revoke demo panel. Every chain action goes through one typed adapter (`apps/web/src/lib/adapters/`): `mock` for UI review, `live-reads` (checks real, wallet steps simulated), `live` (everything real: MetaMask on Base Sepolia, Concordium Wallet for Web on testnet). Builder transactions from Concordium's MCP server are checked before any wallet prompt (`lib/wallets/registryBuilders.ts`); contract schemas are pinned by module reference. Agent cards are served at `/cards/base-sepolia/<id>.json`, a pure function of the id.
- **Attester** (Node and Hono, Render free plan, no disk): polls the registry indexer every 15 s and sweeps marked agents every 2 min, reads agents and bindings through the hosted MCP server, credentials over gRPC, and Base over JSON-RPC. It decides (`core/decide.ts`), then writes or revokes the mark (`reconcile.ts`), one reconcile per agent at a time. At start it rebuilds its state from its own marks on Base, so nothing depends on a disk.
- **Evidence:** canonical JSON (token, badge, owner account, IDP, guardians, threshold, validTo, fleet size, card hash, Concordium block), written inside the mark as a `data:` URI with its SHA-256 as `feedbackHash`. No identity attributes.
- **Contracts** (Foundry, Base Sepolia): `QuorrelGate` (answerable when the validator's latest mark is live, exact, and issued to the key that still owns the agent) and `BountyBoard` (demo, pays only answerable agents).
- **Agent doors:** MCP server at `POST /mcp` on the attester (`check_agent`, `list_marks`, `deep_check`); x402 deep check at `/v1/deep-check/:id`, priced in CCD, settled by an in-process facilitator.
- **Revoke demo:** `POST /v1/demo/run` unlinks and relinks our own demo agent's key on Concordium with a separate demo account, so a visitor watches a revocation cross both chains; spaced by cooldowns and a daily cap.

## Trust model (stated in the README)
Quorrel's attester is a trusted relay on testnet. Every mark links to evidence anyone can re-check directly on Concordium. Path to production: k-of-n independent attesters, then a ZK light-client proof of Concordium state verified on Base.
