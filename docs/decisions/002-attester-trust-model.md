# 002: Trusted attester with public evidence, not a trustless bridge

**Date:** 19 Nov 2026. **Status:** proposed.

**Context:** Base cannot read Concordium state. The options are a light-client or ZK proof of Concordium finality on Base (weeks of work, research-grade), a general messaging bridge (none supports Concordium), or a relay.

**Decision:** a single Quorrel attester relays a verified result, and every mark carries a hash-pinned evidence JSON that anyone can re-verify against Concordium with an open script.

**Why:** it ships in the window, judges can check it end to end, and it is honest.

**Trade-offs:** the attester is trusted, and we say so. The production path, written in the README, is k-of-n attesters, then a ZK light-client proof.
