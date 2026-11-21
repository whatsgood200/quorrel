# Deploying the attester to Fly.io

The image builds on Fly's remote builders, so Docker is not needed locally. Commands are PowerShell, run from the repository root.

## Right's steps (once)
1. Create a Fly.io account at https://fly.io and add a card. Fly requires one even for small apps; this app fits within a few dollars a month.
2. Install flyctl:
   ```powershell
   iwr https://fly.io/install.ps1 -useb | iex
   ```
3. Log in (this opens the browser):
   ```powershell
   fly auth login
   ```
4. Tell the agent you are logged in. The agent then runs the commands below.

## Agent's steps
```powershell
fly apps create quorrel-attester
fly volumes create quorrel_state --app quorrel-attester --region ams --size 1 --yes
fly deploy --config services/attester/fly.toml --dockerfile services/attester/Dockerfile .
```
The first deploy runs in **dry-run mode**: it reads Concordium and Base and serves the API, but writes nothing on chain.

## Secrets (Right enters these; never in chat, files or git)
When the validator and payment accounts exist:
```powershell
fly secrets set QUORREL_VALIDATOR_KEY=0x... --app quorrel-attester
fly secrets set CCD_FACILITATOR_KEY=... CCD_FACILITATOR_ADDRESS=... --app quorrel-attester
```
Setting a secret restarts the app. Then `https://quorrel-attester.fly.dev/healthz` shows `"mode":"live"` and `"paymentsConfigured":true`.

## Checks after each deploy
- `https://quorrel-attester.fly.dev/healthz` returns status `ok` with no `lastError`.
- `https://quorrel-attester.fly.dev/v1/agents/1` returns a Base Sepolia agent.
- 11 quick requests return a 429 on the last one (the rate limit uses Fly's `fly-client-ip`).

## Emergency stop
- Stop new marks but keep revocations running: `fly secrets set PAUSE_ISSUANCE=1 --app quorrel-attester`.
- Stop everything: `fly scale count 0 --app quorrel-attester`.
