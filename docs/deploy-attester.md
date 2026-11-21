# Deploying the attester

Primary host: **Render free** (no card). Alternative: **Fly.io** (card, a few dollars a month, more reliable). Both build `services/attester/Dockerfile` on the host's own builders; Docker is not needed locally.

The attester needs no disk on either: at every start it rebuilds its marks from its own events on Base (from `MARKS_FROM_BLOCK`), and the evidence lives inside each mark on Base.

## Render free (primary)

Render facts that shape this setup (render.com/docs/free, 21 Nov 2026):
- A free service sleeps after 15 minutes without inbound traffic and takes about a minute to wake.
- 750 free hours a month: enough for one service running all month.
- No persistent disk; Render may restart a free service at any time. Recovery from Base covers both.
- Render documents no client-IP header, so we measure it ourselves (step 5).

### Right's steps
1. Sign up at https://render.com with **GitHub** (no card).
2. In Render: **New, Blueprint**, pick the `whatsgood200/quorrel` repository (grant Render access to it when asked). Render reads `render.yaml` from the repo root.
3. Render asks for the four secret values. For the first deploy leave all four **empty**: the attester then runs in dry-run mode (reads only, writes nothing).
4. Click **Apply**. Tell the agent the service URL (expected `https://quorrel-attester.onrender.com`).
5. Keep it awake with two free pingers hitting `https://<service>/healthz` every 5 minutes:
   - https://uptimerobot.com (free, no card): HTTP monitor, 5-minute interval.
   - https://cron-job.org (free, no card): a job every 5 minutes.

### Agent's steps after the first deploy
- Check `/healthz` and `/v1/agents/1`.
- Measure the client IP: call `/diag/headers` once normally and once with a forged `X-Forwarded-For: 6.6.6.6`. If the real address is the **last** entry and the forged one stays to its left, set `CLIENT_IP_SOURCE=xff-rightmost`; if Render sets a header the client cannot override, use `header:<name>`. Then set `DIAG_HEADERS=0`. Record the result in the threat model (finding 23).

### Secrets later (Right enters them in Render, Environment tab; never in chat or git)
- `QUORREL_VALIDATOR_KEY`: the Base Sepolia validator key (switches the attester to live writes)
- `MARKS_FROM_BLOCK`: the Base block of the validator's first mark (the agent tells you the number)
- `CCD_FACILITATOR_ADDRESS`, `CCD_FACILITATOR_KEY`: the Concordium account that settles x402 payments

### Emergency stop
- Stop new marks, keep revocations: set `PAUSE_ISSUANCE=1`.
- Stop everything: **Suspend** the service in the Render dashboard.

## Fly.io (alternative, card required)
```powershell
iwr https://fly.io/install.ps1 -useb | iex
fly auth login
fly apps create quorrel-attester
fly volumes create quorrel_state --app quorrel-attester --region ams --size 1 --yes
fly deploy --config services/attester/fly.toml --dockerfile services/attester/Dockerfile .
fly secrets set QUORREL_VALIDATOR_KEY=0x... MARKS_FROM_BLOCK=... --app quorrel-attester
```
Fly's proxy overwrites `fly-client-ip`, so `fly.toml` already sets `CLIENT_IP_SOURCE=header:fly-client-ip`.

## Checks after every deploy
- `/healthz` returns status `ok`, no `lastError`, and a recent `lastPollAt`.
- `/v1/agents/1` returns a Base Sepolia agent.
- Eleven quick requests from one machine: the last returns 429.
