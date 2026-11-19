# 001: Write the countermark to ERC-8004's official Reputation Registry

**Date:** 19 Nov 2026. **Status:** proposed (Phase 1).

**Context:** Quorrel must make a Concordium fact readable on Ethereum. ERC-8004's Identity and Reputation registries are officially deployed on Base Sepolia (`0x8004A818...`, `0x8004B663...`). The Validation Registry has code in the official repo but no official deployment, and its spec is under revision.

**Decision:** post the mark with `giveFeedback` from a dedicated Quorrel validator key, using tag `quorrel/answerable` with value 100, `feedbackURI` set to the evidence JSON and `feedbackHash` set to its SHA-256. Remove it with `revokeFeedback`. Gate contracts read only feedback from the Quorrel validator address.

**Why:** the official registry is already indexed by the ecosystem's explorers and scorers (8004scan, RNWY, 8k4), so the mark is visible with zero integration work. A self-deployed Validation Registry would be invisible to them.

**Trade-offs:**
- Feedback is semantically a review, not a validation. We mitigate with an explicit tag and evidence.
- If the final contract requires owner pre-authorization for feedback, the operator signs it in the bind flow. This is checked in the day-2 spike.
- Fallback: our own ValidationRegistry deployment (a Could item).
