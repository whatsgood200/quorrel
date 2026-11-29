# Deployments

Concordium Trusted Agents Hackathon (Encode Club), from 19 Nov 2026. Our contracts are deployed on Base Sepolia (28 Nov); the lifecycle rows fill in as each transaction lands.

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
| QuorrelGate | [`0xFbDf308A4EC6963BADBC0ae2b0dDA9a205f439ef`](https://base-sepolia.blockscout.com/address/0xFbDf308A4EC6963BADBC0ae2b0dDA9a205f439ef) | [`0x5c115c44…`](https://base-sepolia.blockscout.com/tx/0x5c115c44227024e7093a99aadb1c4a6d1bb7a2d9275ecd5854f698ddf0d1b029) | yes, Sourcify exact match |
| BountyBoard | [`0x7D7400DE06DbaC18c3118d92622CA2D9C06d02c4`](https://base-sepolia.blockscout.com/address/0x7D7400DE06DbaC18c3118d92622CA2D9C06d02c4) | [`0xc81facdf…`](https://base-sepolia.blockscout.com/tx/0xc81facdfbdc00cfc637f00d0000ce20f9f9df7e810d5c34c10db1c6fde7317b8) | yes, Sourcify exact match |

Deployed 28 Nov 2026 in block 64,673,261 by A. Demo jobs funded by A in block 64,687,500: job 0, 0.01 ETH ([`0x3e81ed47…`](https://base-sepolia.blockscout.com/tx/0x3e81ed47e84ef0abf0e5d048a7a851fddaa35b1e782994527f468bfd9275d47b)); job 1, 0.005 ETH ([`0xe65796ba…`](https://base-sepolia.blockscout.com/tx/0xe65796bae7cc9a396c3feb511c6d6fb8ffabab53a44944070adcb49419bd4096)). Checked after deploy: `validator()` is B, `identity()` and `reputation()` are the official ERC-8004 registries, `BountyBoard.gate()` is QuorrelGate.

Accounts (public addresses only, created 28 Nov 2026; ours, test funds):

| Role | Address |
|---|---|
| A, deployer | [`0x278178122795e15dfb5df6c44d2877f3a098957c`](https://base-sepolia.blockscout.com/address/0x278178122795e15dfb5df6c44d2877f3a098957c) |
| B, Quorrel validator (the only address whose marks count) | [`0x7c03830f5f883fa3061dc2a6c763f798d0cd6dae`](https://base-sepolia.blockscout.com/address/0x7c03830f5f883fa3061dc2a6c763f798d0cd6dae) |
| C, demo agent owner | [`0xadc09cc01afa8ef87a91e15bacc69db83935bd81`](https://base-sepolia.blockscout.com/address/0xadc09cc01afa8ef87a91e15bacc69db83935bd81) |
| D, hero agent owner | [`0xbcf173f4ba94ee1580df55f61e609b355768b4a9`](https://base-sepolia.blockscout.com/address/0xbcf173f4ba94ee1580df55f61e609b355768b4a9) |

## Our ERC-8004 agents on Base Sepolia

| Agent | Id | Owner | Created |
|---|---|---|---|
| Tallyfin bookkeeping agent (hero, in the video) | [10960](https://quorrel.vercel.app/agents/10960) | D | [`0xb56453c6…`](https://base-sepolia.blockscout.com/tx/0xb56453c61db5518d1cc414968f23ec8677976eb863b04718948be3b830923614), block 64,860,170 |
| Quorrel demo agent (revoke demo) | [10961](https://quorrel.vercel.app/agents/10961) | C | [`0xa22e1516…`](https://base-sepolia.blockscout.com/tx/0xa22e1516a2e6bedf3741fb8afdef20cc1606406cfb4dd32be4a889bd9c059d7e), block 64,860,304 |

## Concordium testnet accounts (ours, test CCD)

| Role | Address | Identity |
|---|---|---|
| F, hero operator | [`4puoPPa2RnYJV4GXp5NQtiySnaVzSrPZrLGLByqxWc9cdDZ7Y1`](https://ccdexplorer.io/testnet/account/4puoPPa2RnYJV4GXp5NQtiySnaVzSrPZrLGLByqxWc9cdDZ7Y1) | Concordium testnet IP (0), test identity; 3 guardians, threshold 2, valid to 2036-11; no attributes revealed |
| E, demo operator | [`3RVKKrXFsrfXAfLfUR4C1ySvB1bjcHKKnUNLmdCaoqEcbsiHC7`](https://ccdexplorer.io/testnet/account/3RVKKrXFsrfXAfLfUR4C1ySvB1bjcHKKnUNLmdCaoqEcbsiHC7) | Concordium testnet IP (0), same test identity as F; nothing revealed |
| G, x402 facilitator | [`3SLDGFg8PByP1ZHM3dKB4ySjSJajyNv8F2jsajbs1kSxaoSJDp`](https://ccdexplorer.io/testnet/account/3SLDGFg8PByP1ZHM3dKB4ySjSJajyNv8F2jsajbs1kSxaoSJDp) | Concordium testnet IP (0), same test identity as F; nothing revealed |

## One full lifecycle on chain

| Step | Network | Transaction |
|---|---|---|
| Tallyfin's key bound to F (CIS-8 `registerExternalKey`) | Concordium testnet | [`c5ae56c5…8f16`](https://ccdexplorer.io/testnet/transaction/c5ae56c50c81a2bc7c818a4805052b25f53bb13e3fc8701095bbdcea408f8f16), 07:57:31 UTC |
| Tallyfin registered with the linked key (CIS-8004 `register`, token 1563) | Concordium testnet | [`b9b0062d…dbe3`](https://ccdexplorer.io/testnet/transaction/b9b0062d13e3ce263ded591903c5b8633cc7fe2c84de8fafbc28870b546ddbe3), 07:57:55 UTC |
| Mark written on Tallyfin (`giveFeedback`, evidence inside) | Base Sepolia | [`0x4d25d80b…a524`](https://base-sepolia.blockscout.com/tx/0x4d25d80bd353b54744e711dc28b6ec9c64c42287a16b815ef2c29d388b2aa524), 07:58:06 UTC |
| `QuorrelGate.isAnswerable(10960)` | Base Sepolia | `true` |
| Claim with someone else's agent | Base Sepolia | **Refused** before sending (simulated): "the connected wallet does not own this agent" (video) |
| Key unlinked on Concordium (revoke demo, agent 10961) | Concordium testnet | [`989fb4c1…728f`](https://ccdexplorer.io/testnet/transaction/989fb4c1e401c616feed0e638953894f2277aea03bba4a5a6f51d81d2274728f) |
| Mark withdrawn (`revokeFeedback`), gate reads `false` | Base Sepolia | [`0x1d1e939b…716a`](https://base-sepolia.blockscout.com/tx/0x1d1e939ba8de3f5946a90479cca2ca83b9c4ae5d46bc3785073547a5029b716a) |
| Claim paid, claim after revocation, stranger forging the tag | Base Sepolia | **Not run on chain.** Proven on a fork of the live ERC-8004 registries (`contracts/script/rehearse-lifecycle.sh`, 9 of 9 checks) and by `test_attack_forgedTagFromStranger_ignored`, `test_revokedAgent_refused` |

### Hero run on Tallyfin (29 Nov 2026, recorded for the video)

| Step | Network | Proof |
|---|---|---|
| D connects (Rabby) and F connects (Concordium Wallet); Tallyfin (10960) picked | site | video, 0:21 to 0:52 |
| Tallyfin's key signs the 251 CIS-8 canonical bytes | Base key, off chain | video |
| Key bound to F (`CIS-8.registerExternalKey`), "Bound in c5ae56…8f16" | Concordium testnet | [F's transactions](https://ccdexplorer.io/testnet/account/4puoPPa2RnYJV4GXp5NQtiySnaVzSrPZrLGLByqxWc9cdDZ7Y1) |
| Registered: token 1563, badge `JyP9UPygV6wyRZioQ3ZZE`, card `/cards/base-sepolia/10960.json` | Concordium testnet | registry entry |
| Mark written (index 1, four marks: 1 agent, Concordium testnet IP, 2 of 3, 2036-11) | Base Sepolia | [`0x4d25d80b…`](https://base-sepolia.blockscout.com/tx/0x4d25d80bd353b54744e711dc28b6ec9c64c42287a16b815ef2c29d388b2aa524), 07:58:06 UTC |
| `QuorrelGate.isAnswerable(10960)` | Base Sepolia | `true` |
| Claim with someone else's agent (13) | Base Sepolia | refused: "the connected wallet does not own this agent" (video, 1:22) |

### Revoke demo, second run (29 Nov 2026, 09:57 UTC, filmed)

Unlink [`989fb4c1…`](https://ccdexplorer.io/testnet/transaction/989fb4c1e401c616feed0e638953894f2277aea03bba4a5a6f51d81d2274728f), withdraw [`0x1d1e939b…`](https://base-sepolia.blockscout.com/tx/0x1d1e939ba8de3f5946a90479cca2ca83b9c4ae5d46bc3785073547a5029b716a), gate false, relink [`0217d2e3…`](https://ccdexplorer.io/testnet/transaction/0217d2e3ed4b615fff0953c390723a917f0fa30e6462d5e7755ce40a7e6f195a), fresh mark [`0x6f69f1da…`](https://base-sepolia.blockscout.com/tx/0x6f69f1dac1cafef49da7a86a5d8099a2ea5754f64e0c79bef5ab80fb457ccb02), gate true. The whole crossing took about 30 seconds.

### Rehearsal on the demo agent (28 Nov 2026)

| Step | Network | Proof |
|---|---|---|
| C's key bound to E (CIS-8, status Active) | Concordium testnet | E's transactions: [ccdexplorer](https://ccdexplorer.io/testnet/account/3RVKKrXFsrfXAfLfUR4C1ySvB1bjcHKKnUNLmdCaoqEcbsiHC7) |
| Demo agent registered: token 1561, badge `JyP9UMnid3x7mKFDLRFZ2`, card `/cards/base-sepolia/10961.json` | Concordium testnet | registered 2026-11-28 20:00:03 UTC |
| Mark written on agent 10961 (`giveFeedback`, evidence inside, hash `0xc67c4f73…`) | Base Sepolia | [`0x169e71ea…`](https://base-sepolia.blockscout.com/tx/0x169e71eab4dec09bdf5a9ccd30ac8e9c2f5ed01f4a9435dd8f7d2f1c4b456c45), 2026-11-28 20:00:15 UTC, 12 s after registration |
| `QuorrelGate.isAnswerable(10961)` | Base Sepolia | `true` (read 29 Nov); `isAnswerable(10960)` = `false` before Tallyfin is bound |

### Paid deep check over x402 (29 Nov 2026)

- Live terms (from the `PAYMENT-REQUIRED` header of an unpaid call): 10 CCD to G (`3SLDGF…`) on `ccd:4221332d…` (Concordium testnet), fee paid by G as sponsor, resource `https://quorrel-attester.onrender.com/v1/deep-check/<id>`.
- Hostile test: a payment for E's address signed with a random key was refused with `invalid_sender_signature`; nothing was served or settled (`services/attester/scripts/pay-deep-check.ts`).
- Real paid check: F (`4puoPP…`) paid 10 CCD for a deep check of agent 10961; G sponsored the fee; HTTP 200. Payment settled on Concordium testnet: [`49de56e1…`](https://ccdexplorer.io/testnet/transaction/49de56e10fd3426ca38caa32e682659ccdfcf0b305db336aeee14ea3276e4468) (29 Nov 2026).
- What that run exposed: the attester had restarted minutes earlier and was still rebuilding its records with a slow 200-block RPC scan, so the paid answer said "not answerable" while QuorrelGate read true. Fixed the same day: recovery now reads our events from Blockscout in about a second, and while rebuilding the attester answers 503 ("re-reading its marks") instead of any verdict (`test/recoveryFast.test.ts`).

### Revoke demo, first run (29 Nov 2026, 04:49 UTC, run 1)

| Step | Network | Transaction |
|---|---|---|
| Demo owner E unlinks the key (`CIS-8004.setExternalReference` to None) | Concordium testnet | [`9d9c9b08…`](https://ccdexplorer.io/testnet/transaction/9d9c9b08c84c0a873b9401f220c509caf51b6cdd59730e0caae5c9cf3123802e) |
| Attester withdraws the mark (`revokeFeedback`), reason "no CIS-8 key linked" | Base Sepolia | [`0x7a7e00cb…`](https://base-sepolia.blockscout.com/tx/0x7a7e00cbb9f31bb251a021ea15b7fbd33fb29e4c19d9d402b1355cec7b5511c3) |
| `QuorrelGate.isAnswerable(10961)` | Base Sepolia | `false` |
| E links the key again | Concordium testnet | [`3a39ec1f…`](https://ccdexplorer.io/testnet/transaction/3a39ec1f9c00c0c6195efe1c464e7158bd90c7a47b9975d4d7623cf5009f2425) |
| Attester writes a fresh mark (index 2) | Base Sepolia | [`0xc790f51d…`](https://base-sepolia.blockscout.com/tx/0xc790f51d5bd6ee76fee9a03b16cc7a06ad57fbf19cbe87a02fef196677fcdece); gate `true` again |

Both Base transactions were sent by validator B and succeeded (checked with `cast receipt`).

These are our own transactions made to show the flow. They are not user traction.

Fork rehearsal (21 Nov, local Anvil fork of Base Sepolia, not on chain): all nine checks as expected; `contracts/script/rehearse-lifecycle.sh`.

## Reproduce

Steps for the deployer, with an encrypted Foundry keystore: [docs/deploy-contracts.md](docs/deploy-contracts.md). Attester settings: `render.yaml` (secrets are host secrets: `QUORREL_VALIDATOR_KEY`, `CCD_FACILITATOR_KEY`, `DEMO_CCD_KEY`).
