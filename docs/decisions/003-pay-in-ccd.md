# 003: x402 payments in CCD, not a PLT stablecoin

**Date:** 19 Nov 2026. **Status:** proposed.

**Context:** `@x402/concordium` supports native CCD and PLTs. Test PLTs need a manual issuance form with no stated turnaround.

**Decision:** price deep checks and issuance in CCD on testnet. The mainnet path names USDR or EURR (the PLT stablecoins the package already registers).

**Trade-offs:** CCD prices are volatile for a real product. That is acceptable on testnet and stated in the path to production.
