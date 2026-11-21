# Threat model: Quorrel

Reviewed: 19 Nov 2026, updated 21 Nov (findings 16 to 19 from live testing), for deployment v1 (Base Sepolia contracts, Concordium testnet attester, x402 API). Reviewer: agent. Shown to Right: 19 Nov 2026. Findings 4, 6, 10 and 12 accepted by Right the same day.

## 1. Actors
| Actor | What they control | What they want |
|---|---|---|
| Operator | an ERC-8004 agent key (MetaMask), a verified Concordium identity | their agent accepted as answerable |
| Checker | a contract or agent calling QuorrelGate, the check API or MCP | a true answer about an agent |
| Stranger | any wallets, free testnet funds on both chains, possibly one real verified identity | a mark they did not earn, someone else's reward, or to make us spend gas |
| Same-chain bot | transaction ordering on Base | to win a race for a bounty |
| Deployer (us) | the deployer key (no admin powers after deploy) | |
| Quorrel validator key | the only address whose marks count in QuorrelGate | |
| Attester service | the validator key, a gRPC view of Concordium, a Postgres cursor | to mirror Concordium faithfully |
| x402 facilitator account | a funded Concordium testnet account that sponsors fees | to stay funded |
| ERC-8004 team | upgrade rights over the IdentityRegistry and ReputationRegistry proxies | |
| Judge | the live site, no wallet | to verify the claims quickly |

## 2. Entry points
| Entry point | Who can trigger it | Cost to them | Cost to us | What they could gain or break |
|---|---|---|---|---|
| `QuorrelGate.status / isAnswerable / requireAnswerable` (view) | anyone | gas only if called in a transaction | none | a wrong verdict, if marks could be forged |
| ERC-8004 `giveFeedback` (not ours) | anyone except the agent owner or operator | Base gas | none | a fake `quorrel/answerable` mark |
| ERC-8004 `transferFrom` on an agent | the agent owner | Base gas | none | keep a mark after selling the agent |
| `BountyBoard.postJob` | anyone | the reward plus gas | none | nothing |
| `BountyBoard.claim` | anyone | gas | the job's reward | someone else's reward, double payment, reentrancy |
| `BountyBoard.cancel` | the poster | gas | none | cancelling others' jobs |
| CIS-8 `registerExternalKey` + CIS-8004 `register` on Concordium | anyone with a Concordium account (identity required to open one) | testnet fees in free test CCD | **attester writes a mark on Base for each, paying Base gas** | make us pay gas at scale |
| Attester issuance and revocation jobs | triggered by Concordium events | none directly | Base gas per mark or revoke | griefing, stale marks |
| x402 deep-check endpoint | anyone | the price in CCD | facilitator sponsors the fee | drain the sponsor account |
| "Run the revoke demo" button (judge path) | anyone on the site | nothing | gas on both chains per click | griefing |
| Evidence JSON (hosted) | us | n/a | n/a | tampering after the mark is written |
| Free check API and MCP `check_agent` | anyone | nothing | RPC and compute | denial of service |

## 3. Questions answered
- **Can someone take funds that are not theirs?** BountyBoard: no. Claim requires the caller to own the agent and the agent to be answerable; the state is closed before payment; cancel is poster-only. Tests below.
- **Can someone make us pay gas or fees?** Yes, through attester issuance and the demo button, and potentially the facilitator (findings 3, 5, 9). Each is bounded below.
- **Can someone drain a funded account?** The validator and facilitator accounts hold small testnet balances, behind daily caps (findings 3, 5).
- **Can someone block a queue for everyone else?** Attester jobs are per agent with a global cap. Hitting the cap delays new marks, but never blocks revocations, which take priority (finding 3).
- **Can a bot front-run?** Only another answerable agent can win a bounty race. That is acceptable for a first-come demo board (finding 10).
- **Does demo scaffolding let strangers do what production would not?** The demo button (finding 9). It is limited to our own demo agent and rate limited.
- **What happens when funding runs out?** The attester refuses new issuance loudly (health endpoint shows `validatorBalanceLow`) and keeps a reserve for revocations.
- **Is there a way to stop abuse?** The attester has a kill switch env var. QuorrelGate has no admin, so stopping marks means stopping the validator. Revocation needs the validator too, so it keeps a reserve.
- **Replay, reentrancy, rounding, unchecked returns:** CIS-8 canonical bytes name the Concordium account and genesis hash, so a signature cannot be replayed for another account or chain (spike 3). Reentrancy is covered by a test. There is no arithmetic beyond one subtraction-free transfer. The payout return value is checked.

## 4. Findings
| # | Finding | Severity (demo / production) | Decision | Fix, or why accepted | Attack test |
|---|---|---|---|---|---|
| 1 | Anyone can post feedback with tag `quorrel/answerable` on any agent | high / high | **fixed** | QuorrelGate reads only the validator's feedback | `test_attack_forgedTagFromStranger_ignored`, `testFuzz_onlyValidatorCounts`, fork `test_fork_attack_forgedTagIgnored` |
| 2 | A marked agent sold or transferred on Base keeps its mark | high / high | **fixed** | `tag2` holds the bound key; the gate requires `ownerOf(agentId) == boundKey`, so a transfer voids the mark in the same block | `test_attack_transferVoidsMark`, fork `test_fork_attack_transferVoidsMark` |
| 3 | A stranger with one verified identity mints many bound agents, and the attester pays Base gas to mark each | medium / high | **fixed in attester (21 Nov)**; (d) still to build | (a) Mark only when the ERC-8004 owner equals the bound key. (b) Per-Concordium-owner limit of 5 new marks a UTC day. (c) Daily gas budget for new marks (0.02 test ETH) and a revocation reserve (0.002 ETH) below which issuance stops. Revocations are never capped. `PAUSE_ISSUANCE=1` kill switch. (d) Should: issuance paid by x402 | `reconcile.test.ts`: one owner cannot farm more than the daily cap; keeps a revocation reserve; revocation is never blocked by caps |
| 4 | The validator key can mark any agent; a leak breaks every verdict | high / high | **accepted for testnet (Right, 19 Nov)** | The key lives only in the host secret manager, separate from the deployer, with a small balance. The gate's validator is immutable, so rotation means a new gate. Production path: k-of-n attesters, then a ZK light-client proof (decision 002) | n/a (operational) |
| 5 | The x402 facilitator sponsors fees for any payload sent to it | medium / medium | **fix in API** | Use `@x402/concordium`'s nine rules (recipient, amount, asset, expiry bound to sponsorship). `payTo` is fixed server-side. Price is set above the sponsored fee. Rate limit 10 per 10 s per IP and 5 per minute on deep checks. Daily sponsor cap. | API test `rejects_foreign_payTo`, curl loop showing 429 |
| 6 | Attester downtime means a Concordium revocation or credential expiry is not mirrored, so the agent stays marked on Base | medium / high | **accepted for testnet (Right, 19 Nov)** | Health endpoint plus alert, idempotent replay from the last finalized block on restart, expiry swept on every loop. Production: marks with a short validity that the attester refreshes, so silence means expiry | Sweep re-checks every held mark on a timer, so revocation does not depend on event delivery; `reconcile.test.ts`: recovers a mark after state loss so it can still be revoked; read failures change nothing |
| 7 | Reentrancy in `claim` pays twice | high / high | **fixed** | Effects before the transfer; status enum | `test_attack_reentrantClaim` |
| 8 | Double claim, stranger claim, claim after cancel, or cancel by a non-poster | high / high | **fixed** | Status checks and an owner check | `test_attack_doubleClaim`, `test_attack_strangerClaimsWithOthersAgent`, `test_attack_claimAfterCancel`, `test_cancel_refundsPoster_onlyPoster_onlyOpen` |
| 9 | The judge-path "Run the revoke demo" button can be spammed to burn gas on both chains | low / n/a | **fix in web** | Server action only, our demo agent only, one run per 5 minutes globally and per IP, disabled when validator balance is low | API test `demo_button_rate_limited` |
| 10 | Bounty race: two answerable agents claim the same job and the first block wins | low / low | **accepted (Right, 19 Nov)** | First come is the stated rule of the demo board; no funds are at risk | n/a |
| 11 | The hosted evidence file is edited after a mark is written | medium / medium | **fixed by design** | `feedbackHash` on Base pins the SHA-256 of the evidence; an open verifier script re-checks it against Concordium | verifier script test (with the attester) |
| 12 | ERC-8004 registries are upgradeable proxies controlled by the 8004 team; an upgrade could change semantics under the gate | low / medium | **accepted (Right, 19 Nov)** | Pinned to v2.0.0 behaviour; fork tests catch drift; documented in limits | fork suite run before each deploy |
| 13 | A burned or unknown agent makes `ownerOf` revert and bricks callers | medium / medium | **fixed** | `try/catch` returns false | `test_burnedMarkedAgent_falseNotRevert` |
| 14 | A malformed `tag2` from our own attester gives a wrong verdict | low / medium | **fixed** | Strict parser (exact length, hex only); any failure means not answerable | `testFuzz_parseAddress_*`, `test_malformedTag2_notAnswerable` |
| 15 | Evidence or marks leak personal data | high / high | **fixed by design** | Evidence holds only IDP id and name, guardian ids, threshold, credential expiry, fleet size and transaction hashes; never revealed attributes. Concordium proofs here reveal nothing | evidence schema test (with the attester) |
| 16 | The card URL is attacker-chosen: fetching it could reach our own network or cloud metadata (SSRF), or hang the attester | high / high | **fixed** | https on 443 only; every DNS answer must be public unicast (mapped, NAT64, 6to4 judged by their IPv4); connection pinned to the checked address (no DNS rebinding); no redirects; 256 KB cap; one 8 s deadline over DNS, connect and body | `test/safeFetch.test.ts` (31 cases), live refusals in `scripts/try-safeget.ts` |
| 17 | A revoked CIS-8 binding, or an MCP answer for a different key, is taken as proof the key is bound | high / high | **fixed** | Only `status: Active` bindings count; the returned key must be the same curve point (CIS-8 stores keys compressed) and namespace | `test/registry.test.ts` ownerOfKey attacks |
| 18 | Fleet size is under-reported: the MCP caps owner listings at the request limit (max 1,000), and the indexer silently ignores `owner_account=` | medium / medium | **fixed** | Indexer `owner=` total, owner of returned record verified, cross-checked with the chain view when below the cap; disagreement refuses | `test/registry.test.ts` fleetSize cases |
| 19 | Agent card JSON is attacker-controlled: ambiguous or malformed registrations could mark the wrong ERC-8004 agent | high / high | **fixed** | Strict UTF-8 JSON, exactly one registration on our registry (CAIP-10 exact match), integer id, hash must equal the on-chain metadata hash; the bound key must own that agent on Base | `test/core.test.ts` card and decide attacks |
| 20 | An owner breaks or swaps the card after being marked, so an attester that looks marks up via the card loses track and never revokes | high / high | **fixed (21 Nov)** | The attester records which ERC-8004 agent it marked per Concordium token and checks that one on Base; a card naming a different agent, or a changed bound key, revokes the old mark first; two Concordium agents cannot mark the same ERC-8004 agent | `reconcile.test.ts`: card broken after marking; switching the card to another agent; a second Concordium agent cannot mark the same ERC-8004 agent |
| 21 | Attester data rendered by the site could carry a `javascript:` link or a fake hash into an `href` (a compromised or buggy attester becomes a script injection) | high / high | **fixed (21 Nov)** | The web app schema-validates every attester response: https-only links, hex-only hashes, bounded strings, `sample` must be false; anything else is shown as an error, not rendered | `apps/web/src/lib/adapters/live.test.ts`: refuses javascript: link, non-hex hashes, oversized strings |
| 22 | The paid deep check could be served free (missing or misconfigured payment account, or a handler reachable around the paywall) | high / high | **fixed (21 Nov)** | Route answers 503 unless a payment account is configured; the paywall middleware runs before the handler; payTo and price are fixed server-side; x402 packages pinned to 2.31.0 | `test/api.test.ts`: never served unpaid when not configured; handler never runs when the paywall refuses |
| 23 | Rate limit evasion by spoofing a client-IP header | medium / low | **mitigated by config** | `CLIENT_IP_HEADER` is used only when the host's proxy overwrites it (Fly `fly-client-ip`); otherwise the socket address is used | `test/api.test.ts` rate limit cases |

## 5. Accepted by Right
Right, 19 Nov 2026, in reply to the four open findings: "Accept all four". Scope: the testnet build only; each returns to open before any mainnet deployment.
- Finding 4: validator key trust on testnet
- Finding 6: attester liveness on testnet
- Finding 10: bounty race on the demo board
- Finding 12: ERC-8004 registry upgradeability

## 6. Test evidence (21 Nov 2026)
Attester: 101 tests; web: 10 tests (`pnpm --filter attester test`), including SSRF, card, binding and decision attacks; a live read-only dry run on 7 real linked testnet agents refused each one for a named reason (`npx tsx src/check.ts <tokenId>`).

### Contracts (19 Nov)
`forge test`: 30 passed, 4 fork tests skipped without `RUN_FORK`. `RUN_FORK=true forge test --match-path "test/fork/*"`: 4 passed against the live Base Sepolia registries (IdentityRegistry `0x8004A818…`, ReputationRegistry `0x8004B663…`, v2.0.0).
