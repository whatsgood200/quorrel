# Deploying QuorrelGate and BountyBoard to Base Sepolia

Keys never pass through the agent: the deployer key lives in an encrypted Foundry keystore that only Right unlocks. Commands are PowerShell, run from `contracts/`.

## Accounts
- **Deployer:** pays for the two deployments and funds the demo jobs (needs about 0.05 Base Sepolia ETH).
- **Validator:** the only address whose marks count in QuorrelGate. Its key goes into Render as `QUORREL_VALIDATOR_KEY`. It must differ from the deployer (the script refuses otherwise) and should hold about 0.05 ETH for marks and revocations.

## Right's steps (once)
1. Import the deployer key into an encrypted keystore. Foundry asks for the key and a password; neither is stored in plain text:
   ```powershell
   cast wallet import quorrel-deployer --interactive
   ```
2. Deploy and verify on Blockscout (no API key needed). Replace the two addresses (public addresses only):
   ```powershell
   $env:VALIDATOR_ADDRESS="0xVALIDATOR"; forge script script/Deploy.s.sol --rpc-url base_sepolia --account quorrel-deployer --sender 0xDEPLOYER --broadcast --verify --verifier blockscout --verifier-url https://base-sepolia.blockscout.com/api/
   ```
3. Fund the two demo jobs (0.015 ETH in total), using the BountyBoard address printed by step 2:
   ```powershell
   $env:BOARD="0xBOARD"; forge script script/PostJobs.s.sol --rpc-url base_sepolia --account quorrel-deployer --sender 0xDEPLOYER --broadcast
   ```
4. Send the agent the two printed contract addresses. The agent records them in `deployments.md` and wires the site.

## What the script refuses to do
- Deploy on any chain other than Base Sepolia (84532).
- Use a zero validator, or a validator equal to the deployer key.
- Deploy if the ERC-8004 registries have no code at their addresses.

## Rehearsal (already passed, 21 Nov)
`bash script/rehearse-lifecycle.sh` against a local Anvil fork of Base Sepolia: deploy, fund jobs, register a real ERC-8004 agent, then nine checks, all as expected. Refused: a claim before any mark, the owner marking its own agent, a stranger claiming with someone else's agent, a double claim, and a claim after revoke. Ignored: a stranger's forged tag. Accepted: the validator's mark, the owner's claim, the revocation.
