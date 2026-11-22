# Claims a judge can check in two minutes

Each row points at the line that enforces it (as of 22 Nov 2026). Tests: `cd contracts && forge test`, `pnpm --filter attester test`, `pnpm --filter web test`. The live tour is [JUDGES.md](../JUDGES.md).

## The gate on Base (`QuorrelGate`)

| Claim | File | Line | Test or note |
|---|---|---|---|
| Only marks written by Quorrel's validator count; anyone else's `quorrel/answerable` feedback is ignored | `contracts/src/QuorrelGate.sol` | 55 | `getLastIndex(agentId, validator)`; `test_attack_forgedTagFromStranger_ignored`, `testFuzz_onlyValidatorCounts` |
| Only the validator's latest mark counts, and a revoked one never does | `contracts/src/QuorrelGate.sol` | 58-60 | `test_revokedMark_notAnswerable`, `test_latestMarkWins` |
| The mark must be exactly tag `quorrel/answerable`, value 100, 0 decimals | `contracts/src/QuorrelGate.sol` | 60 | `test_wrongTag_notAnswerable`, `test_wrongValueOrDecimals_notAnswerable` |
| The key bound on Concordium must still own the agent: selling or transferring the agent voids the mark at once | `contracts/src/QuorrelGate.sol` | 69-70 | `test_attack_transferVoidsMark` |
| A burned or unknown agent reads false instead of reverting | `contracts/src/QuorrelGate.sol` | 69-72 | `test_burnedMarkedAgent_falseNotRevert` |
| No owner, no pause, no upgrade: registries and validator are immutable | `contracts/src/QuorrelGate.sol` | 21-23 | constructor only |

## The demo bounty board (`BountyBoard`)

| Claim | File | Line | Test or note |
|---|---|---|---|
| Only the agent's current owner can claim with it | `contracts/src/BountyBoard.sol` | 61 | `test_attack_strangerClaimsWithOthersAgent` |
| No payout without a live answerable mark | `contracts/src/BountyBoard.sol` | 62 | `test_claim_refusedWithoutMark`; fork rehearsal `script/rehearse-lifecycle.sh` |
| A job pays once; state changes before the transfer | `contracts/src/BountyBoard.sol` | 60, 65 | `test_attack_doubleClaim`, `test_attack_reentrantClaim` |

## The attester (Concordium to Base)

| Claim | File | Line | Test or note |
|---|---|---|---|
| A mark needs all of: active agent, a CIS-8 EVM key bound to the same Concordium account, a card matching its on-chain hash and naming one ERC-8004 agent, that agent owned by the bound key, an unexpired identity credential with a valid disclosure threshold | `services/attester/src/core/decide.ts` | 15-55 | `test/core.test.ts` decide cases |
| Only an `Active` CIS-8 binding counts | `services/attester/src/sources/registry.ts` | 97 | `test/registry.test.ts` |
| Evidence is written inside the mark on Base and must hash to `feedbackHash` when read back | `services/attester/src/core/evidence.ts` | 104-107 | `test/recover.test.ts` |
| The agent card URL is attacker-controlled: https:443 only, public addresses only, pinned DNS, no redirects, size and time capped | `services/attester/src/sources/safeFetch.ts` | 36-65 | `test/safeFetch.test.ts` (31 cases) |
| Nobody can make us spend unbounded gas: per-owner daily cap and a daily budget, with a reserve kept for revocations | `services/attester/src/state/caps.ts` | 33-38 | `test/reconcile.test.ts` caps |
| The attester rebuilds its state from its own Base events at start (no database) | `services/attester/src/index.ts` | `recover()` | `test/recover.test.ts` |
| One reconcile per agent at a time, across loops and the demo | `services/attester/src/lock.ts` | 5-19 | `test/demo.test.ts` keyed lock |

## Agent doors

| Claim | File | Line | Test or note |
|---|---|---|---|
| MCP server with `check_agent`, `deep_check`, `list_marks`, read-only | `services/attester/src/api/mcp.ts` | whole file | `test/mcp.test.ts`; live: `POST https://quorrel-attester.onrender.com/mcp` |
| The paid deep check is never served unpaid | `services/attester/src/api/server.ts` | deep-check routes | `test/api.test.ts` |
| Every public route is rate limited per client (10 per 10 s; 5 per minute for the paid check; 1 per 5 min to start the demo) | `services/attester/src/api/server.ts` | `rateLimit` uses | `test/api.test.ts`, `test/mcp.test.ts`, `test/demo.test.ts` |

## The operator's wallets (web)

| Claim | File | Line | Test or note |
|---|---|---|---|
| Every transaction the registry builder prepares is checked (account, contract, entrypoint, key, card, hash, token) before the wallet opens | `apps/web/src/lib/wallets/registryBuilders.ts` | whole file | `src/lib/wallets/wallets.test.ts` |
| The builders' JSON serializes byte for byte to their hex under the contracts' own schemas, pinned by module reference | `apps/web/src/lib/wallets/cisSchemas.ts` | generated | `wallets.test.ts` serialization cases |
| A claim that would fail is simulated first and never sent | `apps/web/src/lib/wallets/evm.ts` | `sendCall` | `wallets.test.ts` revert naming |

## What refuses, and where

| Bad input or action | Refused by | File | Line |
|---|---|---|---|
| A stranger writes the same tag on Base | QuorrelGate (filters by validator) | `contracts/src/QuorrelGate.sol` | 55 |
| The agent owner marks its own agent | ERC-8004 ReputationRegistry | upstream | rehearsal step 3 |
| Claim with someone else's agent | BountyBoard | `contracts/src/BountyBoard.sol` | 61 |
| Claim after revocation | QuorrelGate | `contracts/src/QuorrelGate.sol` | 58-60 |
| Key bound to another Concordium account | attester | `services/attester/src/core/decide.ts` | 35 |
| Card changed after binding | attester | `services/attester/src/core/decide.ts` | 41 |
| Card URL pointing at a private address | attester | `services/attester/src/sources/safeFetch.ts` | 39, 58 |
| Builder answer for another key or card | web | `apps/web/src/lib/wallets/registryBuilders.ts` | guards |
