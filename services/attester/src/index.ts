import { ConcordiumGRPCNodeClient } from "@concordium/web-sdk/nodejs";
import { credentials } from "@grpc/grpc-js";
import { loadConfig } from "./config.js";
import { gather } from "./gather.js";
import { buildPaywall } from "./api/payments.js";
import { buildReport } from "./api/report.js";
import { startServer, type HealthState } from "./api/server.js";
import { decide } from "./core/decide.js";
import { reconcile, type Outcome } from "./reconcile.js";
import { BaseReader } from "./sources/base.js";
import { CredentialReader } from "./sources/credential.js";
import { RegistryClient } from "./sources/registry.js";
import { DryRunWriter, EthersWriter, type MarkWriter } from "./sources/writer.js";
import { Store } from "./state/store.js";
import { Watcher } from "./watcher.js";

const cfg = loadConfig();
const key = process.env.QUORREL_VALIDATOR_KEY;
const writer: MarkWriter = key
  ? new EthersWriter(cfg.BASE_RPC_URL, cfg.BASE_CHAIN_ID, cfg.ERC8004_REPUTATION, key, cfg.FEEDBACK_TAG)
  : new DryRunWriter();

const store = new Store(cfg.STATE_PATH);
const registry = new RegistryClient(cfg.CONCORDIUM_NETWORK);
const credentialReader = new CredentialReader(cfg.CONCORDIUM_GRPC_HOST, cfg.CONCORDIUM_GRPC_PORT);
const base = new BaseReader(cfg.BASE_RPC_URL, cfg.BASE_CHAIN_ID, cfg.ERC8004_IDENTITY, cfg.ERC8004_REPUTATION, cfg.FEEDBACK_TAG);
const node = new ConcordiumGRPCNodeClient(cfg.CONCORDIUM_GRPC_HOST, cfg.CONCORDIUM_GRPC_PORT, credentials.createSsl(), { timeout: 15_000 });
const sources = { registry, credentials: credentialReader, base, identityRegistryCaip: `eip155:${cfg.BASE_CHAIN_ID}:${cfg.ERC8004_IDENTITY}` };

const health: HealthState = {
  startedAt: new Date().toISOString(),
  mode: writer.mode,
  validator: writer.address,
  issuancePaused: cfg.PAUSE_ISSUANCE === "1",
  balanceLow: false,
  paymentsConfigured: Boolean(cfg.CCD_FACILITATOR_ADDRESS && process.env.CCD_FACILITATOR_KEY),
  lastPollAt: null,
  lastSweepAt: null,
  lastError: null,
};

const limits = {
  perOwnerDaily: health.issuancePaused ? 0 : cfg.CAP_MARKS_PER_OWNER_DAILY,
  dailyBudgetWei: cfg.CAP_DAILY_BUDGET_WEI,
  revocationReserveWei: cfg.REVOCATION_RESERVE_WEI,
};

const deps = {
  gatherFacts: (t: number) => gather(t, sources),
  activeMark: (id: number) => base.activeMark(id, writer.address),
  blockRef: async () => {
    const s = await node.getConsensusStatus();
    return { height: Number(s.lastFinalizedBlockHeight), hash: s.lastFinalizedBlock.toString() };
  },
  writer,
  store,
  limits,
  evidenceCtx: {
    concordiumNetwork: cfg.CONCORDIUM_CAIP2,
    cis8004: cfg.CIS8004_CONTRACT,
    cis8: cfg.CIS8_CONTRACT,
    baseChainId: cfg.BASE_CHAIN_ID,
    identityRegistry: cfg.ERC8004_IDENTITY,
  },
  publicUrl: cfg.PUBLIC_URL.replace(/\/$/, ""),
  now: () => new Date(),
};

const log = (o: Outcome | { note: string }) => {
  // Agents without a linked key are not candidates; logging each refusal would bury the real events.
  if ("action" in o && o.action === "refused" && o.reasons.includes("no CIS-8 key linked")) return;
  console.log(JSON.stringify({ at: new Date().toISOString(), ...o }));
};
const watcher = new Watcher("https://agent-registry-indexer.concordium.com", cfg.CONCORDIUM_NETWORK, store, (t) => reconcile(t, deps), log);

const reportDeps = { base, store, validator: writer.address, publicUrl: deps.publicUrl, chainId: cfg.BASE_CHAIN_ID };
const facilitatorKey = process.env.CCD_FACILITATOR_KEY;
startServer({
  port: cfg.PORT,
  health: () => health,
  store,
  report: (id) => buildReport(id, reportDeps),
  // Deep check: the free report plus a fresh, full re-verification against Concordium right now.
  deepCheck: async (id) => {
    const report = await buildReport(id, reportDeps);
    if (!report) return { report: null, live: { note: `no ERC-8004 agent ${id} on Base Sepolia` } };
    const held = store.holderOf(id);
    if (!held) return { report, live: { note: "no Concordium agent holds a Quorrel mark on this ERC-8004 agent" } };
    const facts = await gather(held.tokenId, sources);
    const block = await deps.blockRef();
    const decision = decide(facts, true, new Date());
    return {
      report,
      live: {
        checkedAt: new Date().toISOString(),
        concordiumBlock: block,
        stillAnswerable: decision.action === "none" && decision.reasons.includes("already marked"),
        failingChecks: decision.action === "revoke" ? decision.reasons : [],
        credential: facts.credential,
        fleetSize: facts.fleetSize,
      },
    };
  },
  payment:
    cfg.CCD_FACILITATOR_ADDRESS && facilitatorKey
      ? buildPaywall({
          facilitatorAddress: cfg.CCD_FACILITATOR_ADDRESS,
          facilitatorKey,
          payTo: cfg.PAY_TO ?? cfg.CCD_FACILITATOR_ADDRESS,
          priceMicroCcd: cfg.DEEP_CHECK_PRICE_MICROCCD,
          grpc: { host: cfg.CONCORDIUM_GRPC_HOST, port: cfg.CONCORDIUM_GRPC_PORT },
        })
      : null,
  clientIpHeader: cfg.CLIENT_IP_HEADER,
});
console.log(`attester on :${cfg.PORT}, mode ${writer.mode}, validator ${writer.address}, Concordium ${cfg.CONCORDIUM_NETWORK}, Base ${cfg.BASE_CHAIN_ID}`);

async function tick(kind: "poll" | "sweep") {
  try {
    if (kind === "poll") {
      await watcher.poll();
      health.lastPollAt = new Date().toISOString();
    } else {
      await watcher.sweep();
      health.lastSweepAt = new Date().toISOString();
    }
    if (writer.mode === "live") health.balanceLow = (await writer.balanceWei()) < limits.revocationReserveWei * 2n;
    health.lastError = null;
  } catch (e) {
    health.lastError = `${kind}: ${(e as Error).message.slice(0, 200)}`;
    console.error(JSON.stringify({ at: new Date().toISOString(), error: health.lastError }));
  }
}

void tick("poll");
setInterval(() => void tick("poll"), cfg.POLL_MS);
setInterval(() => void tick("sweep"), cfg.SWEEP_MS);
