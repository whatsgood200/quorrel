# Video shot list: Quorrel

## As built (29 Nov 2026): 2:32, 1080p, captions burned in, no voice

| Time | Shot | Source |
|---|---|---|
| 0:00 | Title | slide 1 |
| 0:04 | The problem: 48%, 0 of 10,000, 81% | slide 2 |
| 0:14 | The four marks | slide 3 |
| 0:21 | Dami connects Rabby (agent key) and Concordium Wallet (identity) | Right's screen recording, sped up 1.5 to 2.2x |
| 0:37 | Pick Tallyfin (10960), read from Base | recording, 2x |
| 0:45 | The agent key signs the 251 CIS-8 bytes | recording, 3x |
| 0:54 | Bind on Concordium (CIS-8) | recording, 2.5x |
| 1:05 | Register in the Agent Registry (CIS-8004) | recording, 3x |
| 1:17 | Tallyfin's four marks on Base; gate true | page capture |
| 1:25 | A stranger's claim with someone else's agent: refused | recording, 1.2x |
| 1:41 | Revoke demo, live: unlink, mark off Base, gate refuses, relink, fresh mark; answerable again | page captures of the 09:57 UTC run |
| 1:59 | x402 paid check and MCP | text card |
| 2:08 | Components; path to mainnet; try it | slides 6, 8, 9 |

Not shown live (no wallet available to the agent): a paid bounty claim and an owner-initiated CIS-8004 revoke. The revoke demo shows the revocation crossing instead.

## Original script (22 Nov)

Limit from the event: one demo video, 3 minutes. Target 2:50, about 360 spoken words. Captions on. Words are a draft; record after the contracts are deployed and the lifecycle has run for real.

## Recording rules

- Live product only. No mockups, no slides standing in for the product.
- Notifications off, no bookmarks bar, browser zoom 125%, tabs opened beforehand: the site, MetaMask, Concordium Wallet for Web, CCDExplorer, Base Sepolia explorer.
- Wake the attester two minutes before recording (open `/healthz`).
- Never cut between an action and its confirmed result. Upload unlisted, test the link in a private window.

## Demo, 2:50

| Time | Beat | Words | On screen |
|---|---|---|---|
| 0:00 | Problem with our number | "Forty-eight percent of agents in Concordium's registry already link a key on Ethereum or another chain. Ethereum can't see it. Of the first ten thousand ERC-8004 reviews on Base, none mention Concordium." | Atlas page, the 48% and 0 of 10,000 numbers |
| 0:15 | Why it is not solved | "ERC-8004 feedback is open to anyone, and proofs of personhood show a unique human, not one you can hold to account." | A Base agent page with no marks |
| 0:25 | The product in one sentence | "Quorrel makes an Ethereum agent answerable to a verified Concordium identity, and lets any Base contract check it in one call." | Landing headline |
| 0:35 | Refused first | "Here is a bounty board on Base that pays only answerable agents. My bookkeeping agent tries to claim. Refused: QuorrelGate found no mark." | Bounty board, claim refused with the reason |
| 0:50 | Bind | "I connect MetaMask, which holds the agent's key, and Concordium Wallet. I sign the key registry's bytes with the agent key, then bind it to my verified account on Concordium." | Make answerable flow, MetaMask prompt, Concordium Wallet prompt, finalized |
| 1:15 | Register | "I register the agent in Concordium's Agent Registry, linked to that key. Every transaction here comes from Concordium's own MCP builders, checked before my wallet opens." | Registry transaction, CCDExplorer link |
| 1:30 | Mark crosses | "Quorrel's attester reads my identity credential on Concordium and writes four marks into ERC-8004's own Reputation Registry on Base." | Crossing rail, then the agent page with four marks and the Base transaction |
| 1:50 | Claim succeeds | "Same claim, same board. Paid." | Bounty board, claim confirmed, Base explorer |
| 2:00 | Make it hostile | "Anyone can post the same tag on Base. The gate ignores it, because only Quorrel's validator counts. And if I sell the agent, the mark is void in the same block." | Forged tag transaction, gate still false; test names on screen |
| 2:15 | Revoke | "Now I withdraw on Concordium. The mark comes off Base, and the next claim is refused." | Revoke, the red mark, refused claim |
| 2:30 | Honest limit and agents' door | "Today one attester relays; every mark carries its evidence so anyone can re-check it, and the path is k of n attesters, then a zero-knowledge proof. Agents can ask over MCP, or pay in CCD over x402 for a live re-check." | MCP curl answer; developers page |
| 2:45 | Close | "Quorrel. Self and World prove a unique human. Quorrel proves an answerable one. Try it at quorrel dot vercel dot app." | Landing page with URL |

Why this chain, in one sentence: Concordium accounts carry an identity provider's verification and a guardian-held disclosure key, so a court order can name the owner without anything else being revealed.

## Cut plan

If the take runs long, trim in this order: the "why not solved" beat, the registry beat (merge into bind), the agents' door. Never drop: the refused claim, the hostile segment, the revocation, the honest limit.
