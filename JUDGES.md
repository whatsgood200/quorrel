# Quorrel for judges: try it in three minutes

Quorrel lets any Ethereum contract or agent see whether a verified, answerable person stands behind an ERC-8004 agent, using that person's Concordium identity. It runs on Concordium testnet and Base Sepolia with test tokens only.

**Open:** https://quorrel.vercel.app (phone or desktop). No wallet, no sign-in.

The attester runs on a free host that sleeps when idle. If the first check says it is waking, wait up to a minute; later calls are fast.

## 1. Check an agent (30 seconds)

1. Type `13` into the box on the landing page and press **Check agent**. Agent 13 is a real ERC-8004 agent on Base Sepolia, owned by someone else.
2. You see its name, read live from Base, and **No answerable owner**: nobody has bound a verified Concordium identity to it.
3. Try `1` and `14` too. Every value comes from Base Sepolia and the Concordium registry at the moment you ask.

## 2. Watch a revocation cross (2 minutes)

1. Open the demo agent: https://quorrel.vercel.app/agents/10961 (it shows **Answerable** and four marks: Owner, Verified by, Traceable, Valid to).
2. Press **Run the revoke demo**. With our demo keys, the owner unlinks the agent's key on Concordium. Each step appears with its transaction: **Quorrel withdraws the mark on Base**, then **QuorrelGate now refuses the agent**, then the key is linked again and a fresh mark is written.
3. While the mark is off, open the **Bounty board** with the demo agent: the claim is refused by the contract, naming QuorrelGate.

## 3. Ask it as an agent would (30 seconds)

```bash
curl -s https://quorrel-attester.onrender.com/mcp \
  -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"check_agent","arguments":{"agent_id":13}}}'
```

You get `"answerable": false` with the reasons. Any MCP client can add `https://quorrel-attester.onrender.com/mcp` as a server; the tools are `check_agent`, `list_marks` and `deep_check`.

## 4. Try to break it (optional)

- Post feedback on any ERC-8004 agent with the tag `quorrel/answerable` from your own Base Sepolia wallet. QuorrelGate ignores it: only Quorrel's validator counts (`contracts/src/QuorrelGate.sol` line 55; test `test_attack_forgedTagFromStranger_ignored`).
- Type `abc` or `-1` into the check box: refused with a plain message. Call `/v1/agents/1` more than ten times in ten seconds: answered 429.
- Transfer a marked agent to another address: the gate reads false in the same block, with no attester involved (`test_attack_transferVoidsMark`).

## Proof on chain

| What | Network | Address or transaction |
|---|---|---|
| Concordium Agent Registry, key registry | Concordium testnet | `<12802,0>`, `<12801,0>` |
| ERC-8004 Identity and Reputation registries | Base Sepolia (84532) | `0x8004A818…`, `0x8004B663…` |
| QuorrelGate, BountyBoard (ours, source verified) | Base Sepolia | [`0xFbDf308A…`](https://base-sepolia.blockscout.com/address/0xFbDf308A4EC6963BADBC0ae2b0dDA9a205f439ef), [`0x7D7400DE…`](https://base-sepolia.blockscout.com/address/0x7D7400DE06DbaC18c3118d92622CA2D9C06d02c4) |
| Bind, register, mark (Tallyfin); revoke and re-mark (demo agent) | both | bind [`c5ae56c5…`](https://ccdexplorer.io/testnet/transaction/c5ae56c50c81a2bc7c818a4805052b25f53bb13e3fc8701095bbdcea408f8f16), register [`b9b0062d…`](https://ccdexplorer.io/testnet/transaction/b9b0062d13e3ce263ded591903c5b8633cc7fe2c84de8fafbc28870b546ddbe3), mark [`0x4d25d80b…`](https://base-sepolia.blockscout.com/tx/0x4d25d80bd353b54744e711dc28b6ec9c64c42287a16b815ef2c29d388b2aa524), revoke demo in [deployments.md](deployments.md) |

All addresses and transactions: [deployments.md](deployments.md).

## Each sponsor tool, with proof

| Concordium component | What it does in Quorrel | Code |
|---|---|---|
| Concordium ID (account credential) | The marks: identity provider, guardians, threshold, expiry, read for every mark | `services/attester/src/sources/credential.ts` |
| CIS-8 key registry | Proves the agent's Ethereum key belongs to the verified account | `apps/web/src/lib/wallets/registryBuilders.ts`, `services/attester/src/sources/registry.ts` |
| CIS-8004 Agent Registry | The public, revocable record; revocation is mirrored to Base | `services/attester/src/reconcile.ts` |
| Agent Registry MCP server | Transaction builders for the operator (checked before signing); registry reads for the attester | `apps/web/src/lib/wallets/registryBuilders.ts` |
| x402 on Concordium | Paid live re-check of an agent, priced in CCD | `services/attester/src/api/payments.ts` |

## Where to look in the code

- The decision to mark or revoke: `services/attester/src/core/decide.ts` and `services/attester/src/reconcile.ts`
- The gate: `contracts/src/QuorrelGate.sol`
- The operator's wallet flows: `apps/web/src/lib/adapters/real.ts`
- Every claim with file and line: [docs/claims.md](docs/claims.md)
- What is not built yet: [docs/limits.md](docs/limits.md)
