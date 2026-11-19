<!-- Record every address and transaction the moment it lands. This file feeds README.md, JUDGES.md and the submission form. -->

# Deployments

Concordium Trusted Agents Hackathon (Encode Club), from 19 Nov 2026. Deployer: not yet created (contracts land in Phase 3).

## Web app

| What | URL | Notes |
|---|---|---|
| Production | https://quorrel.vercel.app | Vercel project `quorrel`, root `apps/web`, auto-deploys from `main` |
| Health | https://quorrel.vercel.app/api/health | returns `{data:{status:"ok"}}` |

## External contracts we use (not ours)

| Network | Contract | Address |
|---|---|---|
| Concordium testnet | CIS-8004 Agent Registry | `<12802,0>` |
| Concordium testnet | CIS-8 External Key Registry | `<12801,0>` |
| Base Sepolia (84532) | ERC-8004 IdentityRegistry v2.0.0 | `0x8004A818BFB912233c491871b3d84c89A494BD9e` |
| Base Sepolia (84532) | ERC-8004 ReputationRegistry v2.0.0 | `0x8004B663056A597Dffe9eCcC1965A193B7388713` |

## <Network> (chain <id>), explorer <url>

| Contract | Address | Deploy transaction | Source verified |
|---|---|---|---|
| <name> | `<address>` | `<tx>` | <yes or no> |

## One full lifecycle on chain

<!-- Run this before submitting. Every step is a clickable transaction. -->

| Step | Transaction |
|---|---|
| Create or mint | `<tx>` |
| Use | `<tx>` |
| Settle | `<tx>` |
| Redeem or withdraw | `<tx>` |
| Replay or bad input | **Refused**: `<tx or test>` |

These are our own transactions made to show the flow. They are not user traction.

## Sponsor integrations

| Sponsor | What | Address, id or transaction |
|---|---|---|
| <sponsor> | <market, workflow, feed, index> | `<value>` |

## Reproduce

```
<the exact deploy and seed commands, with env names only>
```
