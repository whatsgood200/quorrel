# Quorrel feasibility spikes (19 Nov 2026)

Verdict: **go**. Every link in the chain works or has a confirmed path. Nothing below is mocked; each dry-run hit Concordium testnet through gRPC `invokeContract` (simulated, no fee, nothing stored).

| # | Question | Result | Evidence |
|---|----------|--------|----------|
| 1 | Does the hosted Agent Registry MCP serve testnet? | **Pass.** 41 tools; every tool takes `network: "testnet"`. | `contract_info` on testnet (below) |
| 2 | Testnet contract addresses | **Pass.** CIS-8004 `<12802,0>` (module `0e5747...d3eb`), CIS-8 `<12801,0>` (module `3236c1...9afd`), admin `3whdieGHx43KKRwQYbC5pAUdmWZ61B7yreNRU9i36MtdCvajR8`. Docs list mainnet only. | MCP `contract_info` |
| 3 | Can an Ethereum key be bound to a Concordium account on testnet? | **Pass.** A fresh secp256k1 key signed the canonical bytes with `personal_sign`; `CIS-8.registerExternalKey` dry-run succeeded, used 1,789 energy, emitted 1 event. | `scripts/spikes/cis8.mjs` |
| 4 | Key format gotcha | The public key must be the **65-byte uncompressed key with the `04` prefix**. Without `04`, the contract rejects with `-7102`. The docs say only "uncompressed, no 0x". | same script, second case |
| 5 | Can a CIS-8004 agent carry the Ethereum key as `external_reference`? | **Pass with order.** A plain `register` dry-run succeeds (2,107 energy). A `register` with a `Cis8` reference to an **unbound** key is rejected (`-7206`): the registry checks CIS-8 on chain. So bind first, then register. That is the anti-spoofing property Quorrel relies on. The full bind-then-register sequence needs a funded account (human step). | `scripts/spikes/reg.mjs` |
| 6 | Where does the result land on Ethereum? | **Pass, with a choice.** On Base Sepolia, the official ERC-8004 IdentityRegistry `0x8004A818BFB912233c491871b3d84c89A494BD9e` and ReputationRegistry `0x8004B663056A597Dffe9eCcC1965A193B7388713` are live (code present). The ValidationRegistry exists in the official repo (`ValidationRegistryUpgradeable.sol`) but has **no official deployment**, and its spec is "under active update". | `eth_getCode` on `https://sepolia.base.org`; erc-8004/erc-8004-contracts README |
| 7 | Can agents pay for countermarks with x402 on testnet? | **Pass.** `@x402/concordium` 2.31.0 (12 Nov) ships client, server and facilitator. Exact scheme over V1 sponsored transactions; native CCD is supported, so no PLT request is needed. Testnet CAIP-2 `ccd:4221332d34e1694168c2a0c0b3fd0f27`; gRPC `grpc.testnet.concordium.com:20000`. We run our own facilitator. | package README and `src/constants.ts` in x402-foundation/x402 |
| 8 | Can Quorrel post feedback about agents it does not own, with no owner pre-authorization? | **Pass.** Base Sepolia ReputationRegistry v2.0.0 has no `feedbackAuth`: `giveFeedback` from a stranger simulates successfully; from the owner it reverts "Self-feedback not allowed"; for a non-existent agent it reverts. **Threat:** anyone can post a `quorrel/answerable` tag, so gates must read only Quorrel's validator address. | `scripts/spikes/fb.mjs` (eth_call), `ReputationRegistryUpgradeable.sol` lines 95 to 110 |

## Design decisions these force
- **Ethereum write target:** primary is the official **ReputationRegistry** (live, canonical, read by existing ERC-8004 explorers). The Quorrel validator posts `giveFeedback(agentId, 100, 0, "concordium-human-backed", <tag2>, endpoint, evidenceURI, evidenceHash)` and revokes it with `revokeFeedback` when the Concordium agent is revoked. Secondary is our own deployment of the reference **ValidationRegistry**, pointed at the official IdentityRegistry, labelled honestly as our deployment. Decide in Phase 1.
- **Order of operations:** CIS-8 bind, then CIS-8004 register with `external_reference`, then card plus badge, then pin the hash, then the EVM attestation.
- **Payments:** CCD over x402, sponsored by our facilitator account. Ask about a stablecoin PLT later only if it adds judge value.

## Open risks
- Revocation mirroring needs a watcher (indexer `/events/recent` or gRPC finalized blocks). Budget a day.
- `giveFeedback` rejects the agent's owner or operator as submitter, so the validator must be a separate EVM key. That is fine and is the design.
- A sponsor KYB requirement may apply on mainnet. This is a production-path item, not a testnet blocker.
