# Quorrel: three design directions for the main screen (19 Nov 2026)

The main screen is the landing page and check page in one: a checker pastes an agent and reads who answers for it. Each direction uses the same real content:
- the claim
- a check box
- a sample report for a demo agent, labelled as a sample
- our registry survey numbers (mainnet, 19 Nov 2026)

Brief (from `docs/plan.md`):
- **Users:** an agent operator on Base (desktop, two wallets) and a checker (an agent, a contract, or a person deciding whether to deal).
- **The one job:** show at a glance whether an agent has an answerable human behind it, and the evidence.
- **Three words for the feel:** official, exact, calm.
- **Avoid:** crypto neon, purple gradients, glass, rows of identical cards, and the stock AI looks (cream with terracotta, near-black with acid green, broadsheet hairlines, SaaS card kit, caps eyebrows everywhere).

## A. Papers (passport data page)
The agent gets travel papers. The report is a passport data page with a machine-readable zone. The countermark is a visa stamp.
- **Colour:** security-print mint `#E4EDE8`, guilloche line `#BCD2C8`, passport navy ink `#16223B`, slate `#51607A`, stamp crimson `#B1244B`, valid green `#1E7A52`.
- **Type:** Schibsted Grotesk (display and body), IBM Plex Mono (machine-readable lines and identifiers only).
- **Memorable thing:** the data page with its two machine-readable lines and a rotated visa stamp.
- **Corners:** 6px on the data page (like a laminated card), sharp everywhere else.

## B. Crossing (dark, two shores)
The page is the bridge. Concordium is on the left shore and Base on the right, and the mark travels across once on load.
- **Colour:** night navy `#0E1828`, panel `#15233A`, rule `#283B5C`, paper text `#E9EEF6`, mist `#8F9DB6`, signal amber `#FFB547`.
- **Type:** Archivo at 125% width, weight 800 (display); Manrope (body); JetBrains Mono (addresses and transaction hashes only).
- **Memorable thing:** the full-width crossing rail with both registries named, and the mark arriving on Base.
- **Corners:** pill buttons, 14px panels.

## C. Hallmark (assay punches)
Silver is hallmarked with four punches: maker, standard, assay office and date letter. Quorrel strikes four on an agent:
- **Owner:** the maker; also shows fleet size.
- **Verified by:** the standard; the identity provider.
- **Concordium:** the office.
- **Valid to:** the date letter; credential expiry.
- **Colour:** silver ground `#E8EAED`, steel ink `#22262D`, pewter `#5E6570`, punch `#2E333A`, verdigris (answerable) `#2D7A6A`, oxblood (revoked) `#7B2230`.
- **Type:** Bodoni Moda (display, engraved feel), Instrument Sans (body). No mono, because the punches carry the data.
- **Memorable thing:** the row of four struck punches, each with a plain-words caption.
- **Corners:** sharp. The punch shapes (shield, oval, rectangle, cut corner) are the only curves.

## Review against the brief
- A first used a cream ground. I changed it to security-print mint, so it isn't the stock cream look and passports really use it.
- B first used near-black with green. I changed it to navy with amber, which is warmer and reads as a signal lamp, not a terminal.
- None of the three emphasizes a single headline word in colour, puts caps eyebrows above every section, or uses rows of identical cards.

## Correction (21 Nov)
The mockups show "0 linked to another chain". That number was wrong (the indexer omits the link field). The built app uses the corrected figures: 2,464 of 5,176 mainnet agents link a key on another chain.
