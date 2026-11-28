# Deployments

Concordium Trusted Agents Hackathon (Encode Club), from 19 Nov 2026. Our contracts are not deployed yet; the rows below fill in as each transaction lands.

## Web app

| What | URL | Notes |
|---|---|---|
| Production | https://quorrel.vercel.app | Vercel project `quorrel`, root `apps/web`, auto-deploys from `main` |
| Health | https://quorrel.vercel.app/api/health | returns `{data:{status:"ok"}}` |
| Attester API and MCP | https://quorrel-attester.onrender.com | Render free plan from `render.yaml`; `/healthz`, `/v1/agents/:id`, `/mcp`, `/v1/demo` |
| Agent cards | https://quorrel.vercel.app/cards/base-sepolia/<id>.json | bytes are a pure function of the id |

## External contracts we use (not ours)

| Network | Contract | Address |
|---|---|---|
| Concordium testnet | CIS-8004 Agent Registry | `<12802,0>` |
| Concordium testnet | CIS-8 External Key Registry | `<12801,0>` |
| Base Sepolia (84532) | ERC-8004 IdentityRegistry v2.0.0 | `0x8004A818BFB912233c491871b3d84c89A494BD9e` |
| Base Sepolia (84532) | ERC-8004 ReputationRegistry v2.0.0 | `0x8004B663056A597Dffe9eCcC1965A193B7388713` |

## Base Sepolia (84532), explorer https://base-sepolia.blockscout.com

| Contract | Address | Deploy transaction | Source verified |
|---|---|---|---|
| QuorrelGate | to come | to come | to come |
| BountyBoard | to come | to come | to come |

Accounts (public addresses only, created 28 Nov 2026; ours, test funds):

| Role | Address |
|---|---|
| A, deployer | [`0x278178122795e15dfb5df6c44d2877f3a098957c`](https://base-sepolia.blockscout.com/address/0x278178122795e15dfb5df6c44d2877f3a098957c) |
| B, Quorrel validator (the only address whose marks count) | [`0x7c03830f5f883fa3061dc2a6c763f798d0cd6dae`](https://base-sepolia.blockscout.com/address/0x7c03830f5f883fa3061dc2a6c763f798d0cd6dae) |
| C, demo agent owner | [`0xadc09cc01afa8ef87a91e15bacc69db83935bd81`](https://base-sepolia.blockscout.com/address/0xadc09cc01afa8ef87a91e15bacc69db83935bd81) |
| D, hero agent owner | [`0xbcf173f4ba94ee1580df55f61e609b355768b4a9`](https://base-sepolia.blockscout.com/address/0xbcf173f4ba94ee1580df55f61e609b355768b4a9) |

## One full lifecycle on chain

| Step | Network | Transaction |
|---|---|---|
| Agent key bound (CIS-8 `registerExternalKey`) | Concordium testnet | to come |
| Agent registered with the linked key (CIS-8004 `register`) | Concordium testnet | to come |
| Claim refused before the mark (simulated, no transaction sent) | Base Sepolia | shown in the video |
| Mark written (`giveFeedback`, evidence inside) | Base Sepolia | to come |
| Claim paid | Base Sepolia | to come |
| Unlinked or revoked on Concordium | Concordium testnet | to come |
| Mark withdrawn (`revokeFeedback`) | Base Sepolia | to come |
| Claim after revocation | Base Sepolia | **Refused**: to come |
| Stranger forges the tag | Base Sepolia | ignored by the gate: to come |

These are our own transactions made to show the flow. They are not user traction.

Fork rehearsal (21 Nov, local Anvil fork of Base Sepolia, not on chain): all nine checks as expected; `contracts/script/rehearse-lifecycle.sh`.

## Reproduce

Steps for the deployer, with an encrypted Foundry keystore: [docs/deploy-contracts.md](docs/deploy-contracts.md). Attester settings: `render.yaml` (secrets are host secrets: `QUORREL_VALIDATOR_KEY`, `CCD_FACILITATOR_KEY`, `DEMO_CCD_KEY`).
