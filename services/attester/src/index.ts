import { ConcordiumGRPCNodeClient } from "@concordium/web-sdk/nodejs";
import { credentials } from "@grpc/grpc-js";
import { loadConfig } from "./config.js";
import { gather } from "./gather.js";
import { buildPaywall } from "./api/payments.js";
import { buildReport } from "./api/report.js";
import { parseClientIpSource, startServer, type HealthState } from "./api/server.js";
import { decide } from "./core/decide.js";
import { reconcile, type Outcome } from "./reconcile.js";
import { BaseReader } from "./sources/base.js";
import { CredentialReader } from "./sources/credential.js";
import { RegistryClient } from "./sources/registry.js";
import { DryRunWriter, EthersWriter, type MarkWriter } from "./sources/writer.js";
import { recoverFromLogs } from "./state/recover.js";
import { Store } from "./state/store.js";
import { readOurMarks, readOurMarksBlockscout } from "./sources/markLog.js";
import { Watcher } from "./watcher.js";
import { Contract, JsonRpcProvider } from "ethers";
import { loadPinnedSchema, sendSetExternalReference, type EvmKeyRef } from "./demo/externalRef.js";
import { revokeDemo, type RevokeDemo } from "./demo/revokeDemo.js";
import { keyedLock } from "./lock.js";
import { TransactionHash } from "@concordium/web-sdk";
import { toTxStatus } from "./sources/txStatus.js";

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
  recovering: writer.mode === "live" && cfg.MARKS_FROM_BLOCK !== undefined,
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
  now: () => new Date(),
};

const log = (o: Outcome | { note: string }) => {
  // Agents without a linked key are not candidates; logging each refusal would bury the real events.
  if ("action" in o && o.action === "refused" && o.reasons.includes("no CIS-8 key linked")) return;
  console.log(JSON.stringify({ at: new Date().toISOString(), ...o }));
};
// One reconcile per Concordium agent at a time, across the poll loop, the sweep and the revoke demo.
const withLock = keyedLock();
const reconcileLocked = (t: number) => withLock(t, () => reconcile(t, deps));
const watcher = new Watcher("https://agent-registry-indexer.concordium.com", cfg.CONCORDIUM_NETWORK, store, reconcileLocked, log);

/** The revoke demo runs only with every demo setting present, a live writer, and the demo key in a host secret. */
function buildDemo(): RevokeDemo | undefined {
  const demoKey = process.env.DEMO_CCD_KEY;
  const { DEMO_TOKEN_ID: tokenId, DEMO_ERC8004_ID: erc8004Id, DEMO_CCD_ACCOUNT: account, DEMO_EVM_PUBKEY: pub } = cfg;
  if (tokenId === undefined || erc8004Id === undefined || !account || !pub || !demoKey) return undefined;
  const linkKey: EvmKeyRef = { namespace: `eip155:${cfg.BASE_CHAIN_ID}`, keyType: "secp256k1-uncompressed", publicKeyHex: pub.replace(/^0x/, "").toLowerCase() };
  let schema: Promise<ArrayBuffer> | null = null;
  const pinned = () => (schema ??= loadPinnedSchema(node).catch((e) => { schema = null; throw e; }));
  const gate = cfg.QUORREL_GATE
    ? new Contract(cfg.QUORREL_GATE, ["function isAnswerable(uint256) view returns (bool)"], new JsonRpcProvider(cfg.BASE_RPC_URL, cfg.BASE_CHAIN_ID))
    : null;
  return revokeDemo({
    tokenId,
    erc8004Id,
    unlink: async () => sendSetExternalReference(node, account, demoKey, await pinned(), tokenId, null),
    relink: async () => sendSetExternalReference(node, account, demoKey, await pinned(), tokenId, linkKey),
    reconcileNow: () => reconcileLocked(tokenId),
    gateAnswerable: async () => (gate ? Boolean(await gate.isAnswerable(erc8004Id)) : null),
    blocked: () =>
      writer.mode !== "live" ? "the attester is in dry-run, so it writes nothing on Base"
      : health.issuancePaused ? "issuance is paused"
      : health.balanceLow ? "the validator's Base Sepolia balance is low; the demo is off until it is topped up"
      : null,
    now: () => new Date(),
    cooldownMs: cfg.DEMO_COOLDOWN_MS,
    maxRunsPerDay: cfg.DEMO_MAX_RUNS_PER_DAY,
  });
}

const reportDeps = { base, store, validator: writer.address, publicUrl: cfg.PUBLIC_URL.replace(/\/$/, ""), chainId: cfg.BASE_CHAIN_ID, recovering: () => health.recovering };
const facilitatorKey = process.env.CCD_FACILITATOR_KEY;
startServer({
  port: cfg.PORT,
  publicOrigin: cfg.PUBLIC_URL,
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
  clientIp: parseClientIpSource(cfg.CLIENT_IP_SOURCE),
  demo: buildDemo(),
  txStatus: async (hash) => {
    try {
      return toTxStatus(await node.getBlockItemStatus(TransactionHash.fromHexString(hash)));
    } catch (e) {
      // gRPC NOT_FOUND: the node has not seen this hash.
      if (/not.?found/i.test(String((e as { code?: string }).code ?? "") + (e as Error).message)) return null;
      throw e;
    }
  },
  mcp: {
    publicUrl: cfg.PUBLIC_URL.replace(/\/$/, ""),
    paymentsConfigured: Boolean(cfg.CCD_FACILITATOR_ADDRESS && facilitatorKey),
    priceMicroCcd: cfg.DEEP_CHECK_PRICE_MICROCCD,
    gate: cfg.QUORREL_GATE ?? null,
  },
  diagHeaders: cfg.DIAG_HEADERS === "1",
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

/**
 * The chain is the source of truth: before any loop runs, read back our own marks from Base so a host with no
 * persistent disk loses nothing that matters. Loops start only after recovery, so a mark whose card broke while
 * we were down is still found and revoked.
 */
async function recover(): Promise<void> {
  if (writer.mode !== "live" || cfg.MARKS_FROM_BLOCK === undefined) {
    console.log(JSON.stringify({ at: new Date().toISOString(), note: "recovery skipped (dry-run or MARKS_FROM_BLOCK unset)" }));
    health.recovering = false;
    return;
  }
  const from = Math.max(cfg.MARKS_FROM_BLOCK, store.state.marksScannedTo + 1);
  for (let attempt = 0; ; attempt++) {
    try {
      // Blockscout's log index answers in a request or two; the 200-block RPC scan is the fallback.
      const logs = await readOurMarksBlockscout(cfg.BLOCKSCOUT_API, cfg.ERC8004_REPUTATION, writer.address, from).catch((e) => {
        console.log(JSON.stringify({ at: new Date().toISOString(), note: "blockscout recovery failed, scanning the RPC", error: (e as Error).message.slice(0, 120) }));
        return readOurMarks(cfg.BASE_RPC_URL, cfg.BASE_CHAIN_ID, cfg.ERC8004_REPUTATION, writer.address, from);
      });
      const restored = recoverFromLogs(store, cfg.FEEDBACK_TAG, logs.marks, logs.revokes);
      store.state.marksScannedTo = logs.scannedTo;
      store.save();
      console.log(JSON.stringify({ at: new Date().toISOString(), note: "recovered from Base", from, to: logs.scannedTo, ...restored }));
      health.recovering = false;
      return;
    } catch (e) {
      health.lastError = `recovery: ${(e as Error).message.slice(0, 200)}`;
      await new Promise((r) => setTimeout(r, Math.min(60_000, 5_000 * (attempt + 1))));
    }
  }
}

void recover().then(() => {
  void tick("poll");
  setInterval(() => void tick("poll"), cfg.POLL_MS);
  setInterval(() => void tick("sweep"), cfg.SWEEP_MS);
});
