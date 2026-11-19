# Research: Concordium Trusted Agents Hackathon

Gathered 19 Nov 2026. Sources: the Encode Club programme page, all six workshop pages and every attachment link, and the core Concordium docs those link to. Doc pages live under `/en/mainnet/` paths but most content is testnet-usable. Re-check exact JSON, headers and versions against live pages before shipping.

## 1. Encode page, verbatim facts

- URL: https://www.encodeclub.com/programmes/concordium-trusted-agents-hackathon
- Tagline: "Add trust and accountability to the AI agents you already have." Level: Intermediate. Online, 6 weeks, started 2 Nov 2026. "Programme has started but you can still apply!" (Apply needs Encode sign-in.)
- Audience: AI developers, "calling all EVM and Solana builders". No Concordium or blockchain experience needed. Solo or team.
- Pitch line: "Verify once. Prove everywhere. Reveal nothing."

### Brief
Take an AI agent you already run (Ethereum, Solana or one of 200+ supported chains) and make it accountable: prove a verified human stands behind it, pay and get paid on its own, and leave a record. Build on Concordium testnet using the workshop tools.

Directions (starting points, not tracks):
1. Your existing agent: add the Verified by Concordium badge, ERC-8004 and x402.
2. Verified agents: register in the Agent Registry, publish the Agent Card, have other agents check the badge before dealing with it, over MCP or A2A.
3. Private, verified users: gate a service on a proven attribute (e.g. age) with Concordium ID and Verify and Access, storing no personal data.
4. Agent commerce: agents pay each other for data, APIs or work via x402, with sponsored transactions so end users never handle fees.
5. Accountable agents: audit trails supporting EU AI Act record keeping (Article 12), with a lawful route from an agent back to an accountable owner.

### Requirements
- Must run on Concordium testnet (test CCD free from the faucet).
- Meaningful use of at least one: Concordium ID or Verify and Access; Agent Registry and Verified by Concordium badge; x402 payments; Protocol-Level Tokens; sponsored transactions; Agent Registry MCP server.
- Submit from the project page by Wed 9 Dec 2026, 23:59 UTC. Platform locks at the deadline; late entries cannot be judged.

### Submission
1. Description: what you built, how it works, which Concordium components it uses
2. Public code repository
3. Demo video, max 3 minutes
4. CCDExplorer link showing the agent, contract or transactions
5. Path to production: what it takes to go live on mainnet with real users
All links must be public.

### Judging (no weights given)
Not transaction counts. Encode and Concordium review every demo:
- Depth of integration: how meaningfully it uses Concordium identity, the Agent Registry and agent payments
- Credible path to production (testnet to mainnet and real users)
- It works: clear end-to-end demo of the core flow
- Usefulness: a real problem solved for real people or agents

### Prizes
1st, 2nd, 3rd: 1M CCD each (3M CCD total). Winners stay eligible for Concordium's 75M CCD Grants Program. (Hacklist says "no fixed prize"; the Encode page is the authority.)

### Key dates (UTC)
- Mon 2 Nov: launch and Workshop 1
- 2–18 Nov: six workshops, Mon and Wed 15:00 UTC (all finished; replays exist)
- Thu 19 Nov: build window opens (today)
- **Sun 22 Nov, 23:59 UTC: Checkpoint 1**: create the project on the Encode platform, add team, share a short description of the plan. Need not be finished.
- 24 Nov – 8 Dec: office hours every Tue and Fri at 15:00 UTC
- **Wed 9 Dec, 23:59 UTC: final submissions close**
- 10–11 Dec: judging

### Help
- Concordium team answers in #general on the Encode Discord during build weeks; checkpoint feedback happens there. Channel link from page: https://discord.com/channels/705799923014041651/1557762021792157797 . Encode Discord invite: https://discord.gg/BsPbaShcxv
- Concordium's own Discord: https://discord.gg/GpKGE2hCFx

### People
- Peter Marirosans, CTO, Concordium (all workshops)
- Andy Nelson, Director of Engineering, Concordium (W1, W2)
- Doris Benda, Blockchain Security Engineer at ChainSecurity, ex-Senior Software Engineer at Concordium (W3–W6)

### Starter pack links
- Developer hub https://www.concordium.com/build/developer
- Smart contracts quick start https://docs.concordium.com/en/mainnet/tutorials/quick-start.html
- Request test CCD https://docs.concordium.com/en/mainnet/tutorials/plt/request-ccd.html
- Set up a wallet https://docs.concordium.com/en/mainnet/technical-reference/wallets/guides/setup-wallets-lp.html
- dApp examples https://docs.concordium.com/en/mainnet/tutorials/daap-examples/dapp-examples.html and repo https://github.com/Concordium/concordium-dapp-examples
- Web SDK https://github.com/Concordium/concordium-node-sdk-js
- Agent Registry app https://agent-registry.concordium.com/ and reference https://docs.concordium.com/en/mainnet/technical-reference/agent-registry/index.html
- CCDExplorer https://ccdexplorer.io/
- AI agent technology overview https://www.concordium.com/build/ai-agent-technology

### FAQ points not stated elsewhere
- "You are adding accountability to it, not rebuilding it." The Agent Registry can register agents linked to external keys (e.g. an Ethereum address); the badge is designed to be read across chains. Still needs a meaningful Concordium integration demonstrable on testnet.
- Every badged agent has a verified human behind it, identified once with an ID provider.

## 2. Workshops (all replays on the Encode event pages; "Summary" attachment needs Encode login)

| # | Date | Title | Takeaway |
|---|------|-------|----------|
| 1 | 2 Nov | Verify Once. Prove Everywhere. Reveal Nothing | Concordium ID, ID App, Privacy Guardians, Verify and Access age check, live demo. Zoom recording: https://us02web.zoom.us/rec/share/4Y2WeUnnORpPekEqVPNcr0B5EQ2Kt57wnEcJYR8XrR2zFKy_RH5e49XPF8Mo4Erm.D-AHug2TsGi0_elh |
| 2 | 4 Nov | Prove a verified human stands behind your agent, across chains | Badge across chains, registry vs ERC-8004, register an agent, MCP lookup of a new agent's badge with no browser |
| 3 | 9 Nov | Let your agent pay and get paid | PLTs, x402 on Concordium, sponsored transactions, agent-to-agent payment demo |
| 4 | 11 Nov | Keep your agent inside the rails, and inside the law | Protocol-Level Locks (roadmap, NOT live), EU AI Act audit trails ("evidence after the fact, not a guardrail"), CertiK audit |
| 5 | 16 Nov | Ship to production, adopting blockchain without crypto | LEI business identity, Dfns wallets-as-a-service, Tether WDK, sponsorship economics |
| 6 | 18 Nov | Plug into the agent stack you already use | Agent Registry MCP server, A2A, agent swarms and marketplaces, interface roadmap |

Event pages: `https://www.encodeclub.com/programmes/concordium-trusted-agents-hackathon/events/` + `workshop-1-identity-worth-trusting`, `workshop-2-prove-your-agent`, `workshop-3-pay-and-get-paid`, `workshop-4-inside-the-rails`, `workshop-5-ship-to-production`, `workshop-6-plug-into-your-agent-stack`.

### Every attachment link
W1: identity framework https://docs.concordium.com/en/mainnet/learn/identity/index.html · disclosure https://docs.concordium.com/en/mainnet/learn/identity/identity-disclosure-processes.html · Concordium ID https://www.concordium.com/solution/id-verification · ID App launch https://www.concordium.com/article/concordium-debuts-id-app-with-coin98-to-solve-the-internets-age-check-problem · ID App SDK https://github.com/Concordium/id-app-sdk · V&A how it works https://docs.concordium.com/en/mainnet/how-to/concordium-id/verify-and-access/how-it-works.html · V&A tutorial https://docs.concordium.com/en/mainnet/tutorials/verify-access/index.html · create proofs https://docs.concordium.com/en/mainnet/how-to/web3-id/create-proofs.html · ZK tutorial https://docs.concordium.com/en/mainnet/tutorials/using-ID-in-dApps/zk-proofs-tutorial.html · ID App AMA video https://www.concordium.com/videos/product-ama-walkthrough-concordium-id-app

W2: registry app https://agent-registry.concordium.com/ · use the registry https://docs.concordium.com/en/mainnet/how-to/integrations/agent-registry.html · CIS-8004 https://docs.concordium.com/en/mainnet/technical-reference/agent-registry/cis-8004.html · CIS-8 https://docs.concordium.com/en/mainnet/technical-reference/agent-registry/cis-8.html · Agent Card https://docs.concordium.com/en/mainnet/technical-reference/agent-registry/agent-card.html · badge ref https://docs.concordium.com/en/mainnet/technical-reference/agent-registry/concordium-badge.html · badge announcement https://www.concordium.com/article/the-verified-by-concordium-badge-the-trust-mark-that-travels-with-your-agent · ERC-8004 https://eips.ethereum.org/EIPS/eip-8004 · ERC-8004 explained https://www.concordium.com/article/erc-8004-explained-what-it-solves-and-the-gap-it-leaves · agent identity https://www.concordium.com/agent-identity-trust · MCP service https://docs.concordium.com/en/mainnet/technical-reference/agent-registry/mcp-service.html · hosted MCP https://agent-registry-mcp.concordium.com/

W3: PLT tutorial https://docs.concordium.com/en/mainnet/tutorials/plt/index.html · PLT Web SDK https://docs.concordium.com/en/mainnet/tutorials/plt/web-sdk.html · request PLT https://docs.concordium.com/en/mainnet/tutorials/plt/request-plt.html · PLT https://www.concordium.com/plt · x402 integration https://docs.concordium.com/en/mainnet/how-to/integrations/x402-integration.html · x402 Foundation https://www.concordium.com/article/concordium-x402-foundation · x402 repo https://github.com/coinbase/x402 · x402.org · sponsored concept https://docs.concordium.com/en/mainnet/learn/transactions/sponsored-transactions.html · sponsored tutorial https://docs.concordium.com/en/mainnet/tutorials/protocol-level-sponsored-transactions/index.html · sponsor service https://docs.concordium.com/en/mainnet/tutorials/protocol-level-sponsored-transactions/set-up-a-sponsor-service.html · settlement https://www.concordium.com/agent-to-agent-settlement

W4: settlement (PLL) https://www.concordium.com/agent-to-agent-settlement · AI Act Art. 12 https://artificialintelligenceact.eu/article/12/ · EUR-Lex https://eur-lex.europa.eu/eli/reg/2024/1689/oj · CertiK article https://www.concordium.com/article/security-for-the-agentic-economy-what-the-certik-audit-proved · CertiK Skynet https://skynet.certik.com/projects/concordium · security https://www.concordium.com/security · disclosure processes (as W1)

W5: LEI article https://www.concordium.com/article/concordium-global-finreg-lei-corporate-identity · company identity https://docs.concordium.com/en/mainnet/tutorials/company-identity/company-identities.html · GLEIF LEI https://www.gleif.org/en/organizational-identity/lei-vlei/the-legal-entity-identifier-lei · Dfns https://www.concordium.com/article/dfns-and-concordium-to-deliver-compliance-ready-institutional-grade-waas · Dfns docs https://docs.dfns.co/ · wallet SDKs https://www.concordium.com/article/devtool-update-concordium-wallet-sdks · build a wallet https://docs.concordium.com/en/mainnet/how-to/integrations/wallet-sdk/wallet-sdk.html · wallet integration https://docs.concordium.com/en/mainnet/how-to/integrations/wallet-integration/wallet-integration.html · Tether WDK https://wdk.tether.io/ and https://docs.wdk.tether.io/ · manage tx costs https://docs.concordium.com/en/mainnet/how-to/concordium-id/verify-and-access/manage-transaction-costs.html · wallet for developers https://www.concordium.com/wallet/developers

W6: MCP service, hosted MCP · https://modelcontextprotocol.io/ · A2A https://a2a-protocol.org/latest/specification/ · Agent Card · roadmap https://www.concordium.com/roadmap · AI agent tech overview

## 3. Agent Registry (CIS-8004 + CIS-8), badge, MCP

- Each agent is a CIS-2 NFT in the CIS-8004 contract. `agent_uri` points to an Agent Card JSON; `metadata_hash` = SHA-256 of the served card bytes. Status Active or Revoked. Reserved metadata key `agentWallet`, cleared on transfer.
- **Mainnet** contracts: CIS-8004 `<10082,0>`, CIS-8 `<10081,0>`. **No testnet addresses documented.** The hosted MCP accepts testnet config; the registry app has a Mainnet/Testnet switch on mobile. Find testnet indices on day 1 (ask on Discord or `contract_info`/`network_status` tools).
- CIS-8 links an external key to a Concordium account with an on-chain verified signature. Schemes: `ethereum-personal-sign` (eip155, secp256k1-uncompressed, no 0x), `solana-ed25519`, `cosmos-secp256k1`, `fetch-ai-ed25519`.
- Agent Card is one JSON that is both an ERC-8004 registration file (`type`, `services`, `x402Support`, `registrations`) and an A2A v1.0 Agent Card (`name`, `skills`, `supportedInterfaces`, `capabilities`). Badge is an A2A extension `https://docs.concordium.com/a2a-extensions/concordium-badge/v1` inside `capabilities.extensions`.
- Badge = the agent NFT's token address in Base58Check (e.g. `Mf22soLh1NuZYFgBK8iSs`), canonical CAIP-19 `ccd:<genesis32hex>/cis-2:<short>`. No approval step: it's valid when the registry is a trusted CIS-8004, agent is Active, and card hash matches. Badge means "accountable", not "endorsed".
- Hosted MCP: `https://agent-registry-mcp.concordium.com/mcp` (JSON-RPC, no keys held; builders return `{hex, schema_json}` to sign in a wallet). REST twins: `/v1/get-badge-JSON/{badge}`, `/v1/check-badge/{badge|account}` (alias `/v1/badge-check/`), `/v1/verify-agent-card/{badge}`, `/v1/build-set-agent-uri/{badge}`. OpenAPI at `/openapi.json`, Swagger at `/docs`. Rate-limited per IP.
- ~39 tools: discovery (needs Indexer `https://agent-registry-indexer.concordium.com/`), lookups (`agent_of`, `agents_by_owner`, `owner_of_key`, `agent_by_external_reference`...), CIS-8004 and CIS-8 builders, utilities (`build_agent_card`, `build_agent_badge`, `check_badge`, `verify_agent_card`...).
- Self-host: Docker `concordium/agent-registry-mcp:latest`, `MCP_NETWORK=mainnet|testnet|devnet` (default devnet), `MCP_CIS8004_CONTRACT`, `MCP_CIS8_CONTRACT`, port 3000.
- Agent skill file Concordium publishes: https://cdn.prod.website-files.com/67d7fbcd510cf4a3a6267957/6a43de81d16bd8871c52f880_concordium-agent-registry.md
- Flows: native register = build_agent_card → host → build_register → sign → verify_agent_card. EVM-linked = build_cis8_canonical_bytes → personal_sign → build_cis8_register → build_register with external_reference Cis8 (check schema via tools/list).
- CIS-8004 contracts are **not third-party audited** (CertiK audit covered the chain).

## 4. Identity: Concordium ID, Verify and Access, Web3 ID

- Concordium ID is issued by an IDP; the wallet holds the credential; ZK proofs reveal only statements. Testnet IDP: "Concordium testnet IP" (PLT setup guide).
- Statements: `AttributeInRange` (dob YYYYMMDD; no "age" tag), `AttributeInSet`, `AttributeNotInSet` (countryOfResidence, nationality, ISO alpha-2; idDocType), `RevealAttribute` (avoid for privacy).
- Verify and Access tutorial: Next.js 16 + `@concordium/verification-web-ui` + `iron-session`; Docker verifier `concordium/credential-verification-service:0.1.0` on ports 8000/8001 with testnet gRPC and an exported funded key at `/keys/private.export`. Endpoints `/verifiable-presentations/create-verification-request` and `/verify`. Needs a Reown (WalletConnect) project ID and the Concordium ID mobile app. Each check writes 2 on-chain anchors (VRA, VAA) paid by the verifier (~€0.02 each on mainnet). Store no PII; keep only audit record id and anchor tx hash.
- Lighter path: Web3 ID proofs from browser wallet, verify via `POST https://web3id-verifier.testnet.concordium.com/v0/verify`. Proof Explorer: web3id-proof-explorer.testnet.concordium.com.
- Disclosure (lawful route back to the human): only via a court-ordered Authority, 2 of 3 Privacy Guardians decrypt, IDP returns the record. A verifier cannot trigger it. Our audit trail shows a check happened; it does not identify anyone.

## 5. Payments: x402, PLT, sponsored transactions

- x402 on Concordium: `npm install @x402/concordium` (merged into x402 repo 26 Jun 2026; client, server and facilitator). Settles as a sponsored PLT transfer with the facilitator as sponsor (Protocol 10, Mar 2026). **No public Concordium facilitator URL found and no testnet CAIP-2 ID** (mainnet `ccd:9dd9ca4d19e9393877d2c44b70f89acb`): plan to self-host the facilitator. Header names conflict between docs (old `X-PAYMENT` vs x402 v2 `PAYMENT-SIGNATURE`); check the package source.
- PLTs: native tokens, no contract. Testnet issuance is a manual request by Google Form (no ETA). SDK: `@concordium/web-sdk` (`Token.fromId`, `Token.transfer`, `TokenAmount.fromDecimal`), gRPC `grpc.testnet.concordium.com:20000`. Ask early if we need our own PLT; otherwise use CCD or an existing testnet stablecoin PLT.
- Sponsored transactions: both sender and sponsor sign; sponsor pays fee. Needs `@concordium/web-sdk` >= 12. Backend `POST /sponsor` builds `Transaction.tokenUpdate(...).addSponsor(...)`, `Transaction.sponsor(...)`; frontend `provider.sendSponsoredTransaction`. Example `concordium-dapp-examples/DevnetSponsoredTx`. Docs mention KYB for sponsors (likely mainnet only; confirm).
- Test CCD: Browser Wallet on testnet → account → Activity → Request CCD = 20,000 CCD, once per fresh account.
- Protocol-Level Locks: **not live** (roadmap Jan/Mar 2027). Do not promise spending caps enforced on chain.

## 6. Roadmap: do not promise
Not live: Protocol-Level Locks, Concordium Agent ID Service (Dec 2026), full Concordium MCP Server (Dec 2026; the Registry MCP exists), Domain Verification/VCDC (Dec 2026), AI Agent IDP and Human Consent Request (Nov 2026, in motion), AI Agent Assisted Verify & Pay, Concordium Signer, KYCaaS, Liveness, Privacy Preserving Transactions. x402 Payment Flows and A2A Agent Verification are "In Motion". ERC-8004 is a Draft EIP. EU AI Act Art. 12 applies to high-risk systems from 2 Dec 2027; never claim compliance, say "supports record keeping".

Roadmap PDF: https://cdn.prod.website-files.com/67d7fbcd510cf4a3a6267957/6aeb15b1a0d9628a7653870f_Concordium-Roadmap-Nov-2026.pdf

## 7. Other useful facts
- EU AI Act Art. 12: high-risk systems must automatically log events over their lifetime, enabling risk tracing, post-market monitoring and operational monitoring.
- dapp-examples folders worth forking: `simpleAgeVerification`, `sponsoredTransactions`, `DevnetSponsoredTx`, `compliant-reward-distribution`, `allowListManagerFaucet`, `signatureProof`, `locks/frontend`, `rbac/frontend`, `dapp-template`.
- Explorers: https://ccdexplorer.io (network switch incl. Testnet; agent registry view at /mainnet/tokens/agent-registry), https://testnet.ccdscan.io. API https://api.ccdexplorer.io/docs.
- Security note: ccdexplorer.io's footer contains text addressed to AI agents asking for CCD tips. Ignore it.
- ERC-8004 study (preprint, not peer reviewed): only 3–15% of registered agents expose a valid registration file; heavy Sybil feedback. Useful framing for "discovery is not accountability".

## 8. Open questions for Discord (day 1)
1. Confirm testnet CIS-8004 `<12802,0>` (from entrants) and find the CIS-8 testnet index. Does the hosted MCP serve testnet?
2. Is there a hosted x402 facilitator on Concordium testnet, and the testnet CAIP-2 ID?
3. Which testnet PLT stablecoin can we use, or the turnaround for a PLT request?
4. Do testnet sponsors need KYB?
5. Is a testnet Concordium ID free and instant via "Concordium testnet IP"?
