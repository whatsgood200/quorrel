# Design: Quorrel

## 1. Brief
- **User, device and situation:** two users.
  - The checker: a person, agent or contract about to deal with an unknown Ethereum agent. Any device, often a phone link from chat.
  - The operator: Dami, at a laptop with MetaMask and the Concordium Wallet for Web, making an agent answerable.
- **Their one goal on the main screen:** see at a glance whether an agent has an answerable person behind it, and the proof.
- **Content in priority order:**
  1. The claim
  2. The check box
  3. A sample report with four marks
  4. Registry numbers we measured
  5. The way in for operators
- **Three words for the feel:** official, exact, calm.
- **Avoid:** crypto neon, gradients, glass, identical card rows, caps eyebrows on every section, a single coloured headline word, the cream-and-terracotta and black-and-acid-green defaults.
- **What makes the subject visually its own:** hallmarks. Silver is struck with four punches (maker, standard, assay office, date letter) so that someone answers for it. Quorrel strikes four on an agent:
  - **Owner:** fleet size
  - **Verified by:** the identity provider
  - **Traceable:** guardians and threshold
  - **Valid to:** credential expiry

## 2. Decisions

| Decision | Choice | Why |
|---|---|---|
| Family | Paper and ink, in silver and steel (`--silver #E8EAED`, `--steel #22262D`) | Proof and accountability product; silver ties to hallmarks and avoids the cream default |
| Display face | Bodoni Moda 500 and 700 | Engraved, official; used only for headlines, agent names, punch numerals and big stats |
| Body face | Instrument Sans, 16px | Neutral, readable at small sizes; carries all data and UI |
| Mono face | IBM Plex Mono, for hashes, addresses and code only | Hex must be readable. **Not** used for labels or nav (deliberate exception to the template) |
| Accent | Verdigris `#2D7A6A` = answerable or valid | One meaning only. Oxblood `#7B2230` = revoked or refused. Both are states, not decoration |
| Corners | Sharp (0 to 2px) | One rule; the punch shapes are the only curves |
| Signature detail | The four struck punches, with captions in plain words | Repeated on the landing, check result, agent page, bounty board and in the video |
| Hero visual | Our measured registry numbers, plus a sample plate of punches | Real data, not illustration |
| Crossing rail | B's two-shore rail, restyled in silver and steel, **only** on the "mark issued" tracker and the developer explainer | Shows the mechanism where it matters |

Directions offered to Right on 19 Nov:
- **A. Papers** (a passport data page with a visa stamp)
- **B. Crossing** (dark, two shores)
- **C. Hallmark** (four punches)

**Chosen: C, plus B's rail for the issuance tracker (Right, 19 Nov 2026).**

## 3. Rules for every screen
- Headline under ten words, stating the consequence. No single coloured word; emphasis comes from Bodoni at size. 52px or larger on desktop, negative tracking.
- No caps eyebrow labels. Section headings are short Bodoni sentences. Numbers appear only where content is a sequence (the onboarding steps).
- One obvious main action per screen, and buttons name it: "Check agent", "Bind this key", "Register on Concordium", "Revoke the mark", "Claim this job".
- Every number carries its unit, its source or date, and its network.
- Fee steps: before any paid check or transaction, show **You pay**, **Back right away**, **Most you can lose** and **Most you can make**, where they apply. Network fees on testnet are labelled as test tokens.
- A sample-data banner whenever data is mock or sample.
- A revoked or refused result is its own state, in oxblood, with the reason and the transaction.
- Every screen has loading, empty, error, wallet-disconnected and wrong-network states. Empty states say what to do next.
- Phone first: 44px targets, visible focus ring (`--focus`), labelled fields, reduced motion respected.
- Banned: gradients as decoration, glow, glass, emoji icons, rows of identical cards, placeholder copy.

## 4. Component inventory

| Component | Variants | Notes |
|---|---|---|
| Button | primary (steel), secondary (outline), quiet (text) | sharp corners |
| Punch | owner, verifiedBy, traceable, validTo; states struck, revoked, empty | SVG shapes: shield, oval, rectangle, cut-corner |
| Plate | answerable, revoked, not answerable, not found, loading | groups four punches, name, proof links |
| Crossing rail | steps bound, verified, written; failed step | issuance tracker only |
| Stat | numeral, label, source line | Bodoni numeral |
| Network bar | Concordium testnet, Base Sepolia, wallet state | in the header |
| Evidence row | label, value, transaction link | |
| Notice | sample data, wrong network, error | |

## 5. Self review before showing Right
- [ ] A stranger can say what it does from the first screen in five seconds.
- [ ] Phone width 375px: no sideways scroll, targets 44px or larger.
- [ ] Every state on every screen reachable through the mock scenarios.
