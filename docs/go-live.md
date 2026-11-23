# Go-live runbook

From "accounts exist" to "every judge-facing claim is real". Each step says who does it. Keys never pass through the agent: Right puts them in an encrypted Foundry keystore, a wallet, or a host secret; the agent only ever sees public addresses and transaction hashes.

## 0. Accounts (Right, once)

| # | Account | Chain | Holds | Funds | Lives in |
|---|---|---|---|---|---|
| A | Deployer | Base Sepolia | deploys QuorrelGate and BountyBoard, funds the demo jobs | about 0.05 ETH | Foundry keystore `quorrel-deployer` |
| B | Validator | Base Sepolia | writes and revokes every mark | about 0.05 ETH | Render secret `QUORREL_VALIDATOR_KEY` |
| C | Demo agent owner | Base Sepolia | owns the demo ERC-8004 agent | about 0.01 ETH | Foundry keystore `quorrel-demo` and MetaMask |
| D | Hero agent owner ("Dami") | Base Sepolia | owns the agent in the video | about 0.01 ETH | MetaMask |
| E | Demo operator | Concordium testnet | owns the demo agent's registry entry; the revoke demo signs with it | 20,000 test CCD from the wallet | Concordium Wallet for Web, and its signing key in Render secret `DEMO_CCD_KEY` |
| F | Hero operator | Concordium testnet | the verified identity in the video | 20,000 test CCD | Concordium Wallet for Web |
| G | x402 facilitator | Concordium testnet | settles deep-check payments and pays their fees | 20,000 test CCD | Render secrets `CCD_FACILITATOR_ADDRESS`, `CCD_FACILITATOR_KEY` |

Rules: B differs from A (the deploy script refuses otherwise). E and G are separate accounts, and neither is the validator. Concordium accounts E, F and G need identities from "Concordium testnet IP" (create them in the wallet).

Funding:
- Base Sepolia ETH (about 0.12 in total): faucets listed at https://docs.base.org/base-chain/tools/network-faucets. The Coinbase faucet (https://portal.cdp.coinbase.com/onchain-tools/faucet) gives up to 0.1 ETH per 24 hours; top up from QuickNode (https://faucet.quicknode.com/base/sepolia) or thirdweb (https://thirdweb.com/base-sepolia-testnet). Fund one account, then send the rest from MetaMask.
- Test CCD: in Concordium Wallet for Web, Accounts > Activity > Request CCD gives 20,000 CCD, **once per account and only before the account receives anything**. Request it first, on every new account.

Send the agent the public addresses of A to G. Nothing else.

## 1. Deploy the contracts (Right runs, agent checks)

Follow [deploy-contracts.md](deploy-contracts.md): import A into the keystore, run `Deploy.s.sol` with B as `VALIDATOR_ADDRESS`, then `PostJobs.s.sol`. Send the agent the two printed addresses and the deploy transaction hash.

Agent: verifies both contracts on Blockscout and reads `gate.validator()` back, records everything in `deployments.md`, and gives Right the deploy block for step 2.

## 2. Switch the attester to live (Right, Render dashboard)

Set on the `quorrel-attester` service, then save (Render redeploys):

| Key | Value |
|---|---|
| `QUORREL_VALIDATOR_KEY` | B's private key (secret) |
| `MARKS_FROM_BLOCK` | the deploy block from step 1 |
| `QUORREL_GATE` | the QuorrelGate address |

Agent: checks `/healthz` shows `"mode":"live"` and the validator address B.

## 3. Create the demo agent on Base (Right runs)

From `contracts/`, with C imported as keystore `quorrel-demo` (`cast wallet import quorrel-demo --interactive`):

```powershell
cast send 0x8004A818BFB912233c491871b3d84c89A494BD9e "register(string)" "data:application/json,%7B%22name%22%3A%22Quorrel%20demo%20agent%22%2C%22description%22%3A%22Run%20by%20the%20Quorrel%20team%20to%20show%20a%20revocation%20crossing%20from%20Concordium%20to%20Base.%22%7D" --account quorrel-demo --rpc-url base_sepolia
```

Send the agent the transaction hash; the agent reads the new agent id from it.

## 4. Switch the site to live (agent)

```powershell
vercel env add NEXT_PUBLIC_BOUNTY_BOARD production
```

then `NEXT_PUBLIC_CHAIN_ADAPTER=live`, and a production redeploy. The agent checks every page, the card route and the security headers.

## 5. Bind the demo agent (Right, in the browser, about 5 minutes)

On https://quorrel.vercel.app/answerable with MetaMask on account C and Concordium Wallet on account E: connect both, pick the demo agent, tick the public-link box, approve the signature and the two Concordium transactions. Within a minute or two the agent page shows four marks.

Agent: reads the registry entry (token id, linked key) from chain and gives Right the values for step 6.

## 6. Turn on the revoke demo (Right, Render dashboard)

| Key | Value |
|---|---|
| `DEMO_TOKEN_ID` | from step 5 |
| `DEMO_ERC8004_ID` | from step 3 |
| `DEMO_CCD_ACCOUNT` | E's address |
| `DEMO_EVM_PUBKEY` | from step 5 (the linked key, public) |
| `DEMO_CCD_KEY` | E's signing key (secret): in Concordium Wallet for Web, export E's private key file, and paste only the `signKey` value |

Agent: presses **Run the revoke demo** once and checks all five steps and their transactions.

## 7. The hero lifecycle (Right drives, agent records)

With D and F, as in the video script ([video-shotlist.md](video-shotlist.md)): claim refused, bind, register, mark, claim paid, revoke on Concordium, mark withdrawn, claim refused. Also from any wallet: post a forged `quorrel/answerable` tag and show the gate ignores it. The agent fills the lifecycle table in `deployments.md` with every transaction.

## 8. Payments (Right, Render dashboard)

Set `CCD_FACILITATOR_ADDRESS` (G's address) and `CCD_FACILITATOR_KEY` (G's signing key, secret). Agent: checks an unpaid call answers 402 with a `PAYMENT-REQUIRED` header, then runs one paid deep check end to end and records the payment transaction.

## 9. Submission build (agent, the day before submitting)

Set `QUORREL_REQUIRE_REAL=1` on Vercel production, redeploy, fill every "to come" in the README, JUDGES and deployments, run AGENTS.md Section 15, make the repository public.
